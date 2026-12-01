'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    parseQuantity,
    formatQuantity,
    formatScaleLabel,
    adjustCountableNoun,
    parseScalableText,
    renderScaledText,
    applyRounding,
    initRecipeScaler,
    setCategoryFromPath
} = require('./recipe.js');

/* ==========================================================================
   Unit Tests: Quantity Parsing & Formatting
   ========================================================================== */

describe('parseQuantity', () => {
    it('parses integers and decimals', () => {
        assert.equal(parseQuantity('4'), 4);
        assert.equal(parseQuantity('1.5'), 1.5);
        assert.equal(parseQuantity('.75'), 0.75);
        assert.equal(parseQuantity('  12  '), 12);
    });

    it('parses standalone and mixed Unicode fractions', () => {
        assert.equal(parseQuantity('⅛'), 0.125);
        assert.equal(parseQuantity('¼'), 0.25);
        assert.equal(parseQuantity('⅓'), 1 / 3);
        assert.equal(parseQuantity('⅜'), 0.375);
        assert.equal(parseQuantity('½'), 0.5);
        assert.equal(parseQuantity('⅝'), 0.625);
        assert.equal(parseQuantity('⅔'), 2 / 3);
        assert.equal(parseQuantity('¾'), 0.75);
        assert.equal(parseQuantity('⅞'), 0.875);
        assert.equal(parseQuantity('1½'), 1.5);
        assert.equal(parseQuantity('2 ¼'), 2.25);
        assert.equal(parseQuantity('1⅔'), 1 + 2 / 3);
    });

    it('parses standalone and mixed ASCII fractions', () => {
        assert.equal(parseQuantity('1/4'), 0.25);
        assert.equal(parseQuantity('3/4'), 0.75);
        assert.equal(parseQuantity('1 1/2'), 1.5);
        assert.equal(parseQuantity('2 1/8'), 2.125);
    });

    it('returns null for non-numeric strings', () => {
        assert.equal(parseQuantity(''), null);
        assert.equal(parseQuantity('Salt'), null);
        assert.equal(parseQuantity('to taste'), null);
    });
});

describe('formatQuantity & formatScaleLabel', () => {
    it('formats exact kitchen fractions as Unicode characters', () => {
        assert.equal(formatQuantity(0.125), '⅛');
        assert.equal(formatQuantity(0.25), '¼');
        assert.equal(formatQuantity(1 / 3), '⅓');
        assert.equal(formatQuantity(0.375), '⅜');
        assert.equal(formatQuantity(0.5), '½');
        assert.equal(formatQuantity(0.625), '⅝');
        assert.equal(formatQuantity(2 / 3), '⅔');
        assert.equal(formatQuantity(0.75), '¾');
        assert.equal(formatQuantity(0.875), '⅞');
    });

    it('formats mixed numbers and whole numbers cleanly', () => {
        assert.equal(formatQuantity(1), '1');
        assert.equal(formatQuantity(1.5), '1½');
        assert.equal(formatQuantity(2.25), '2¼');
        assert.equal(formatQuantity(1.999), '2');
        assert.equal(formatQuantity(0.999), '1');
        assert.equal(formatQuantity(0.3333), '⅓');
    });

    it('formats non-kitchen decimals cleanly without erasing small positive values', () => {
        assert.equal(formatQuantity(0.4), '0.4');
        assert.equal(formatQuantity(1.2), '1.2');
        assert.equal(formatQuantity(0.01), '0.01');
        assert.equal(formatQuantity(0), '0');
    });

    it('formats preset scale labels with multiplication sign', () => {
        assert.equal(formatScaleLabel(0.5), '½×');
        assert.equal(formatScaleLabel(1), '1×');
        assert.equal(formatScaleLabel(1.5), '1½×');
        assert.equal(formatScaleLabel(2), '2×');
    });
});

/* ==========================================================================
   Unit Tests: Scaling, Unit Adjustment & Pluralization
   ========================================================================== */

function scaleLine(text, scale, roundMode = null) {
    const parsed = parseScalableText(text);
    assert.ok(parsed, `Expected "${text}" to parse as scalable`);
    return renderScaledText(parsed, scale, roundMode);
}

describe('renderScaledText - volume unit adjustments', () => {
    it('steps down quarts and pints to cups when below 1', () => {
        assert.equal(scaleLine('1 qt hot water', 0.5), '2 cups hot water');
        assert.equal(scaleLine('1 qt hot water', 0.25), '1 cup hot water');
        assert.equal(scaleLine('1 pt cream', 0.5), '1 cup cream');
        assert.equal(scaleLine('1 quart broth', 0.5), '2 cups broth');
    });

    it('steps down sub-quarter cups to Tbsp or tsp', () => {
        assert.equal(scaleLine('¼ cup flour', 0.5), '2 Tbsp flour');
        assert.equal(scaleLine('¼ cup flour', 0.25), '1 Tbsp flour');
        assert.equal(scaleLine('¼ cup flour', 0.125), '1½ tsp flour');
    });

    it('steps down sub-tablespoons to teaspoons while preserving style', () => {
        assert.equal(scaleLine('1 Tbsp butter', 0.5), '1½ tsp butter');
        assert.equal(scaleLine('1 tablespoon butter', 0.5), '1½ teaspoons butter');
        assert.equal(scaleLine('3 Tbsp hard butter', 0.5), '1½ Tbsp hard butter');
    });

    it('steps up clean teaspoon/tablespoon multiples when scaling up', () => {
        assert.equal(scaleLine('1½ tsp vanilla', 2), '1 Tbsp vanilla');
        assert.equal(scaleLine('2 Tbsp oil', 2), '¼ cup oil');
        assert.equal(scaleLine('4 Tbsp butter', 2), '½ cup butter');
    });

    it('handles singular and plural cup forms', () => {
        assert.equal(scaleLine('2 cups half and half, heated', 0.5), '1 cup half and half, heated');
        assert.equal(scaleLine('1 cup milk', 2), '2 cups milk');
        assert.equal(scaleLine('1 cup milk', 0.5), '½ cup milk');
    });
});

describe('renderScaledText - weight & countable unit adjustments', () => {
    it('keeps ½ lb as ½ lb and steps down smaller weights to oz', () => {
        assert.equal(scaleLine('1 lb frozen clam meat', 0.5), '½ lb frozen clam meat');
        assert.equal(scaleLine('1 lb frozen clam meat', 0.25), '4 oz frozen clam meat');
        assert.equal(scaleLine('4 oz salt pork, chopped fine', 0.5), '2 oz salt pork, chopped fine');
    });

    it('steps up clean half-pound multiples from oz', () => {
        assert.equal(scaleLine('8 oz cheese', 2), '1 lb cheese');
        assert.equal(scaleLine('12 oz cheese', 2), '1½ lb cheese');
        assert.equal(scaleLine('5 oz cheese', 2), '10 oz cheese');
    });

    it('pluralizes and singularizes countable units', () => {
        assert.equal(scaleLine('2 cans broth', 0.5), '1 can broth');
        assert.equal(scaleLine('1 loaf bread', 2), '2 loaves bread');
        assert.equal(scaleLine('2 loaves bread', 0.5), '1 loaf bread');
    });
});

describe('adjustCountableNoun & non-leading number safety', () => {
    it('singularizes and pluralizes discrete nouns in the primary clause only', () => {
        assert.equal(scaleLine('2 medium Bermuda onions, chopped fine', 0.5), '1 medium Bermuda onion, chopped fine');
        assert.equal(scaleLine('1 large egg, beaten', 2), '2 large eggs, beaten');
        assert.equal(adjustCountableNoun(' Onions, diced', 1), ' Onion, diced');
        assert.equal(scaleLine('1 medium onion, cut into 8 wedges', 2), '2 medium onions, cut into 8 wedges');
    });

    it('never corrupts non-leading numbers on the same ingredient line', () => {
        assert.equal(
            scaleLine('1 qt fresh peeled white potatoes, cut in ¼ inch dices', 0.5),
            '2 cups fresh peeled white potatoes, cut in ¼ inch dices'
        );
        assert.equal(scaleLine('1 quart ½ and ½', 0.5), '2 cups ½ and ½');
    });

    it('returns null for non-numeric lines like "Salt and pepper to taste"', () => {
        assert.equal(parseScalableText('Salt and pepper to taste'), null);
        assert.equal(parseScalableText('Water'), null);
    });

    it('scales ranges cleanly including Yield lines', () => {
        assert.equal(scaleLine('10-12 servings', 0.5), '5-6 servings');
        assert.equal(scaleLine('3-3½ cups flour', 0.5), '1½-1¾ cups flour');
        assert.equal(scaleLine('½ to 1 teaspoons nutmeg', 2), '1 to 2 teaspoons nutmeg');
    });

    it('supports lossless round-trip at scale = 1 preserving exact whitespace and text', () => {
        const samples = [
            '\n        1 qt fresh peeled white potatoes, cut in ¼ inch dices',
            '  1/4 cup flour',
            '1 qt. hot water',
            '10-12 servings'
        ];
        for (const s of samples) {
            assert.equal(scaleLine(s, 1), s);
        }
    });

    it('supports optional rounding modes for cookware sizes', () => {
        assert.equal(applyRounding(2.5, 'ceil'), 3);
        assert.equal(applyRounding(2.5, 'floor'), 2);
        assert.equal(applyRounding(2.4, 'round'), 2);
        assert.equal(applyRounding(0.4, 'floor'), 1);
        assert.equal(scaleLine('6', 0.5), '3');
        assert.equal(scaleLine('5', 0.5, 'ceil'), '3');
    });
});

/* ==========================================================================
   DOM & Integration Tests
   ========================================================================== */

class FakeNode {
    constructor(nodeType) {
        this.nodeType = nodeType;
        this.parentNode = null;
        this.childNodes = [];
    }
    get nextSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.childNodes.indexOf(this);
        return idx >= 0 && idx + 1 < this.parentNode.childNodes.length
            ? this.parentNode.childNodes[idx + 1]
            : null;
    }
    get previousElementSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.childNodes.indexOf(this);
        for (let i = idx - 1; i >= 0; i--) {
            if (this.parentNode.childNodes[i].nodeType === 1) {
                return this.parentNode.childNodes[i];
            }
        }
        return null;
    }
}

class FakeText extends FakeNode {
    constructor(text) {
        super(3);
        this.textContent = text;
    }
}

class FakeElement extends FakeNode {
    constructor(tagName, attrs = {}) {
        super(1);
        this.tagName = tagName.toUpperCase();
        this.attrs = { ...attrs };
        this.className = attrs.class || '';
        this.listeners = {};
        this._text = null;
        this.classList = {
            toggle: (cls, force) => {
                const set = new Set(this.className.split(/\s+/).filter(Boolean));
                const add = force !== undefined ? force : !set.has(cls);
                if (add) set.add(cls); else set.delete(cls);
                this.className = [...set].join(' ');
            },
            contains: (cls) => this.className.split(/\s+/).includes(cls)
        };
    }
    get textContent() {
        if (this.childNodes.length === 0) return this._text || '';
        return this.childNodes.map(c => c.textContent).join('');
    }
    set textContent(val) {
        this.childNodes = [];
        this._text = String(val);
    }
    getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    }
    setAttribute(name, val) {
        this.attrs[name] = String(val);
    }
    appendChild(child) {
        if (child.parentNode) {
            child.parentNode.removeChild(child);
        }
        child.parentNode = this;
        this.childNodes.push(child);
        return child;
    }
    insertBefore(newChild, refChild) {
        if (newChild.parentNode) {
            newChild.parentNode.removeChild(newChild);
        }
        const idx = this.childNodes.indexOf(refChild);
        newChild.parentNode = this;
        if (idx === -1) this.childNodes.push(newChild);
        else this.childNodes.splice(idx, 0, newChild);
        return newChild;
    }
    removeChild(child) {
        const idx = this.childNodes.indexOf(child);
        if (idx !== -1) {
            this.childNodes.splice(idx, 1);
            child.parentNode = null;
        }
        return child;
    }
    addEventListener(event, fn) {
        this.listeners[event] = this.listeners[event] || [];
        this.listeners[event].push(fn);
    }
    click() {
        for (const fn of this.listeners.click || []) fn();
    }
    matches(selector) {
        const [tag, cls] = selector.split('.');
        const tagOk = !tag || this.tagName.toLowerCase() === tag.toLowerCase();
        const clsOk = !cls || this.classList.contains(cls);
        return tagOk && clsOk;
    }
    findAll(predicate, acc = []) {
        for (const child of this.childNodes) {
            if (child.nodeType === 1) {
                if (predicate(child)) acc.push(child);
                child.findAll(predicate, acc);
            }
        }
        return acc;
    }
}

function withMockDom(root, pathname, fn) {
    const prevNode = global.Node;
    const prevDocument = global.document;
    const prevWindow = global.window;

    global.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
    global.window = { location: { pathname } };
    global.document = {
        createElement: (tag) => new FakeElement(tag),
        createTextNode: (text) => new FakeText(text),
        querySelector: (sel) => {
            if (sel === 'p.ingredient[data-scales]') {
                return root.findAll(el => el.matches('p.ingredient') && el.getAttribute('data-scales') !== null)[0] || null;
            }
            return null;
        },
        querySelectorAll: (sel) => root.findAll(el => el.matches(sel))
    };

    try {
        fn();
    } finally {
        global.Node = prevNode;
        global.document = prevDocument;
        global.window = prevWindow;
    }
}

describe('DOM integration: setCategoryFromPath & initRecipeScaler', () => {
    it('populates Category from URL-encoded parent directory', () => {
        const root = new FakeElement('body');
        const td = root.appendChild(new FakeElement('td'));
        const label = td.appendChild(new FakeElement('span', { class: 'label' }));
        label.textContent = 'Category:';
        td.appendChild(new FakeText('OldCategory'));

        withMockDom(root, '/CookBook/recipes/Side%20Dishes/HardNotBoiledEggs.html', () => {
            setCategoryFromPath();
        });

        assert.equal(td.textContent, 'Category:Side Dishes');
    });

    it('leaves recipes without data-scales untouched', () => {
        const root = new FakeElement('body');
        const h3 = root.appendChild(new FakeElement('h3'));
        h3.textContent = 'Ingredients:';
        const p = root.appendChild(new FakeElement('p', { class: 'ingredient' }));
        p.appendChild(new FakeText('1 cup milk'));

        withMockDom(root, '/CookBook/recipes/Soups/Chili.html', () => {
            initRecipeScaler();
        });

        assert.equal(root.findAll(el => el.matches('button.scale-btn')).length, 0);
        assert.equal(p.textContent, '1 cup milk');
    });

    it('scales NoahsArkClamChowder.html end-to-end across ingredients, pot size, and yield', () => {
        const htmlPath = path.resolve(__dirname, '..', 'recipes', 'Soups', 'NoahsArkClamChowder.html');
        const html = fs.readFileSync(htmlPath, 'utf8');

        const ingMatch = html.match(/<p class="ingredient"[^>]*data-scales="([^"]+)"[^>]*>([\s\S]*?)<\/p>/);
        assert.ok(ingMatch, 'NoahsArkClamChowder.html should define data-scales on p.ingredient');
        const potMatch = html.match(/heavy <span class="qty">(\d+)<\/span>-quart pot/);
        assert.ok(potMatch, 'NoahsArkClamChowder.html should wrap pot size in <span class="qty">');
        const yieldMatch = html.match(/<span class="label">Yield:<\/span>([^<]+)<br\/>/);
        assert.ok(yieldMatch, 'NoahsArkClamChowder.html should have a Yield line');

        // Build mock DOM mirroring NoahsArkClamChowder.html structure
        const root = new FakeElement('body');
        const h3 = root.appendChild(new FakeElement('h3'));
        h3.textContent = 'Ingredients:';

        const pIng = root.appendChild(new FakeElement('p', { class: 'ingredient', 'data-scales': ingMatch[1] }));
        const rawLines = ingMatch[2].split(/<br\s*\/?>/);
        for (let i = 0; i < rawLines.length; i++) {
            const line = rawLines[i];
            const parts = line.split(/(<span class="qty">.*?<\/span>)/);
            for (const part of parts) {
                const spanM = part.match(/^<span class="qty">(.*?)<\/span>$/);
                if (spanM) {
                    const sp = new FakeElement('span', { class: 'qty' });
                    sp.textContent = spanM[1];
                    pIng.appendChild(sp);
                } else if (part.length > 0) {
                    pIng.appendChild(new FakeText(part));
                }
            }
            if (i < rawLines.length - 1) {
                pIng.appendChild(new FakeElement('br'));
            }
        }

        const potLi = root.appendChild(new FakeElement('li'));
        potLi.appendChild(new FakeText('Place finely chopped salt pork in a heavy '));
        const potSpan = potLi.appendChild(new FakeElement('span', { class: 'qty' }));
        potSpan.textContent = potMatch[1];
        potLi.appendChild(new FakeText('-quart pot'));

        const yieldP = root.appendChild(new FakeElement('p'));
        const yieldLabel = yieldP.appendChild(new FakeElement('span', { class: 'label' }));
        yieldLabel.textContent = 'Yield:';
        yieldP.appendChild(new FakeText(yieldMatch[1]));

        const getLines = () => pIng.textContent.split('\n').map(l => l.trim()).filter(Boolean);
        const originalLines = getLines();

        withMockDom(root, '/CookBook/recipes/Soups/NoahsArkClamChowder.html', () => {
            initRecipeScaler();

            const buttons = root.findAll(el => el.matches('button.scale-btn'));
            assert.deepEqual(buttons.map(b => b.textContent), ['½×', '1×']);
            assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
            assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');

            // Click ½× preset
            buttons[0].click();
            assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
            assert.equal(buttons[1].getAttribute('aria-pressed'), 'false');

            assert.deepEqual(getLines(), [
                '2 oz salt pork, chopped fine',
                '1 medium Bermuda onion, chopped fine',
                '2 cups fresh peeled white potatoes, cut in ¼ inch dices',
                '2 Tbsp flour',
                '2 cups hot water',
                '½ lb frozen clam meat or ½ lb canned chopped clams in broth',
                '2 cups fresh scalded milk',
                '1 cup half and half, heated',
                '½ tsp MSG',
                'Salt and pepper to taste',
                '1½ Tbsp hard butter'
            ]);
            assert.equal(potLi.textContent, 'Place finely chopped salt pork in a heavy 3-quart pot');
            assert.equal(yieldP.textContent, 'Yield:5-6 servings');

            // Click 1× preset to verify exact lossless restore
            buttons[1].click();
            assert.deepEqual(getLines(), originalLines);
            assert.equal(potLi.textContent, 'Place finely chopped salt pork in a heavy 6-quart pot');
            assert.equal(yieldP.textContent, 'Yield:10-12 servings');
        });
    });
});
