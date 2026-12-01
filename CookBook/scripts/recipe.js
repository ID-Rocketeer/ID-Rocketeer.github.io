(() => {
'use strict';

if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
        setCategoryFromPath();
        initRecipeScaler();
    });
}

function setCategoryFromPath() {
    try {
        // Get the path parts
        const path = window.location.pathname;
        const decodedPath = decodeURIComponent(path);
        const pathParts = decodedPath.split('/');

        // The category is the parent directory (second to last item)
        // clean up empty strings if path ends/starts with slash
        const cleanParts = pathParts.filter(part => part.length > 0);

        if (cleanParts.length >= 2) {
            // recipes/Side Dishes/HardNotBoiledEggs.html -> Side Dishes is at index -2
            const category = cleanParts[cleanParts.length - 2];

            // Find the category label
            const labels = document.querySelectorAll('span.label');
            for (const label of labels) {
                if (label.textContent.trim() === 'Category:') {
                    // The category text is the next sibling text node
                    // We want to replace the text in the parent TD, specifically following the span
                    const parentTd = label.parentNode;

                    // Clear existing text nodes after the label
                    let nextNode = label.nextSibling;
                    while (nextNode) {
                        const toRemove = nextNode;
                        nextNode = nextNode.nextSibling;
                        parentTd.removeChild(toRemove);
                    }

                    // Add the new category text
                    parentTd.appendChild(document.createTextNode(category));
                    break;
                }
            }
        }
    } catch (e) {
        console.error("Error setting category:", e);
    }
}

/* ==========================================================================
   Dynamic Recipe Scaler (opt-in via data-scales on p.ingredient)
   ========================================================================== */

const UNICODE_TO_VALUE = {
    '⅛': 1 / 8,
    '¼': 1 / 4,
    '⅓': 1 / 3,
    '⅜': 3 / 8,
    '½': 1 / 2,
    '⅝': 5 / 8,
    '⅔': 2 / 3,
    '¾': 3 / 4,
    '⅞': 7 / 8
};

const KITCHEN_FRACTIONS = [
    { value: 0, symbol: '' },
    { value: 1 / 8, symbol: '⅛' },
    { value: 1 / 4, symbol: '¼' },
    { value: 1 / 3, symbol: '⅓' },
    { value: 3 / 8, symbol: '⅜' },
    { value: 1 / 2, symbol: '½' },
    { value: 5 / 8, symbol: '⅝' },
    { value: 2 / 3, symbol: '⅔' },
    { value: 3 / 4, symbol: '¾' },
    { value: 7 / 8, symbol: '⅞' },
    { value: 1, symbol: '' }
];

const UNIT_DEFS = {
    // Volume (base: tsp)
    tsp:         { type: 'volume', factor: 1,   style: 'abbr',    canonical: 'tsp' },
    teaspoon:    { type: 'volume', factor: 1,   style: 'verbose', canonical: 'tsp' },
    teaspoons:   { type: 'volume', factor: 1,   style: 'verbose', canonical: 'tsp' },
    tbsp:        { type: 'volume', factor: 3,   style: 'abbr',    canonical: 'tbsp' },
    tbs:         { type: 'volume', factor: 3,   style: 'abbr',    canonical: 'tbsp' },
    tablespoon:  { type: 'volume', factor: 3,   style: 'verbose', canonical: 'tbsp' },
    tablespoons: { type: 'volume', factor: 3,   style: 'verbose', canonical: 'tbsp' },
    cup:         { type: 'volume', factor: 48,  style: 'verbose', canonical: 'cup' },
    cups:        { type: 'volume', factor: 48,  style: 'verbose', canonical: 'cup' },
    pt:          { type: 'volume', factor: 96,  style: 'abbr',    canonical: 'pt' },
    pint:        { type: 'volume', factor: 96,  style: 'verbose', canonical: 'pt' },
    pints:       { type: 'volume', factor: 96,  style: 'verbose', canonical: 'pt' },
    qt:          { type: 'volume', factor: 192, style: 'abbr',    canonical: 'qt' },
    quart:       { type: 'volume', factor: 192, style: 'verbose', canonical: 'qt' },
    quarts:      { type: 'volume', factor: 192, style: 'verbose', canonical: 'qt' },
    gal:         { type: 'volume', factor: 768, style: 'abbr',    canonical: 'gal' },
    gallon:      { type: 'volume', factor: 768, style: 'verbose', canonical: 'gal' },
    gallons:     { type: 'volume', factor: 768, style: 'verbose', canonical: 'gal' },
    // Weight (base: oz)
    oz:          { type: 'weight', factor: 1,   style: 'abbr',    canonical: 'oz' },
    ounce:       { type: 'weight', factor: 1,   style: 'verbose', canonical: 'oz' },
    ounces:      { type: 'weight', factor: 1,   style: 'verbose', canonical: 'oz' },
    lb:          { type: 'weight', factor: 16,  style: 'abbr',    canonical: 'lb' },
    lbs:         { type: 'weight', factor: 16,  style: 'abbr',    canonical: 'lb' },
    pound:       { type: 'weight', factor: 16,  style: 'verbose', canonical: 'lb' },
    pounds:      { type: 'weight', factor: 16,  style: 'verbose', canonical: 'lb' },
    // Countable units (pluralization only)
    can:         { type: 'count', singular: 'can',     plural: 'cans' },
    cans:        { type: 'count', singular: 'can',     plural: 'cans' },
    stick:       { type: 'count', singular: 'stick',   plural: 'sticks' },
    sticks:      { type: 'count', singular: 'stick',   plural: 'sticks' },
    clove:       { type: 'count', singular: 'clove',   plural: 'cloves' },
    cloves:      { type: 'count', singular: 'clove',   plural: 'cloves' },
    slice:       { type: 'count', singular: 'slice',   plural: 'slices' },
    slices:      { type: 'count', singular: 'slice',   plural: 'slices' },
    package:     { type: 'count', singular: 'package', plural: 'packages' },
    packages:    { type: 'count', singular: 'package', plural: 'packages' },
    loaf:        { type: 'count', singular: 'loaf',    plural: 'loaves' },
    loaves:      { type: 'count', singular: 'loaf',    plural: 'loaves' },
    serving:     { type: 'count', singular: 'serving', plural: 'servings' },
    servings:    { type: 'count', singular: 'serving', plural: 'servings' },
    pie:         { type: 'count', singular: 'pie',     plural: 'pies' },
    pies:        { type: 'count', singular: 'pie',     plural: 'pies' }
};

const UNIT_LABELS = {
    tsp:  { abbr: ['tsp', 'tsp'],   verbose: ['teaspoon', 'teaspoons'] },
    tbsp: { abbr: ['Tbsp', 'Tbsp'], verbose: ['tablespoon', 'tablespoons'] },
    cup:  { abbr: ['cup', 'cups'],  verbose: ['cup', 'cups'] },
    pt:   { abbr: ['pt', 'pt'],     verbose: ['pint', 'pints'] },
    qt:   { abbr: ['qt', 'qt'],     verbose: ['quart', 'quarts'] },
    gal:  { abbr: ['gal', 'gal'],   verbose: ['gallon', 'gallons'] },
    oz:   { abbr: ['oz', 'oz'],     verbose: ['ounce', 'ounces'] },
    lb:   { abbr: ['lb', 'lb'],     verbose: ['pound', 'pounds'] }
};

const COUNTABLE_NOUNS = [
    ['onion', 'onions'],
    ['egg', 'eggs'],
    ['pepper', 'peppers'],
    ['potato', 'potatoes'],
    ['tomato', 'tomatoes'],
    ['carrot', 'carrots'],
    ['shallot', 'shallots'],
    ['clove', 'cloves'],
    ['lemon', 'lemons'],
    ['lime', 'limes'],
    ['orange', 'oranges'],
    ['apple', 'apples'],
    ['banana', 'bananas'],
    ['stalk', 'stalks'],
    ['wedge', 'wedges'],
    ['slice', 'slices'],
    ['serving', 'servings'],
    ['loaf', 'loaves'],
    ['pie', 'pies'],
    ['cookie', 'cookies']
];

const QTY_PART = '(?:\\d+\\s*[⅛¼⅓⅜½⅝⅔¾⅞]|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d*\\.\\d+|\\d+|[⅛¼⅓⅜½⅝⅔¾⅞])';
const LEADING_QTY_RE = new RegExp(
    '^(\\s*)(' + QTY_PART + ')(?:(\\s*(?:-|–|to)\\s*)(' + QTY_PART + '))?(?=\\s|$)(.*)$',
    's'
);

function parseQuantity(raw) {
    const s = raw.trim();
    // Whole + unicode fraction (e.g. "1½" or "1 ½")
    const wholeUnicode = s.match(/^(\d+)\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/);
    if (wholeUnicode) {
        return parseInt(wholeUnicode[1], 10) + UNICODE_TO_VALUE[wholeUnicode[2]];
    }
    // Standalone unicode fraction (e.g. "¼")
    if (Object.prototype.hasOwnProperty.call(UNICODE_TO_VALUE, s)) {
        return UNICODE_TO_VALUE[s];
    }
    // Whole + ASCII fraction (e.g. "1 1/2")
    const wholeFrac = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (wholeFrac) {
        return parseInt(wholeFrac[1], 10) + parseInt(wholeFrac[2], 10) / parseInt(wholeFrac[3], 10);
    }
    // ASCII fraction (e.g. "1/4")
    const asciiFrac = s.match(/^(\d+)\/(\d+)$/);
    if (asciiFrac) {
        return parseInt(asciiFrac[1], 10) / parseInt(asciiFrac[2], 10);
    }
    const num = parseFloat(s);
    return Number.isFinite(num) ? num : null;
}

function formatQuantity(value) {
    if (value <= 0) return '0';
    let whole = Math.floor(value);
    const frac = value - whole;

    let bestMatch = null;
    let bestDiff = Infinity;
    for (const candidate of KITCHEN_FRACTIONS) {
        const diff = Math.abs(frac - candidate.value);
        if (diff < bestDiff) {
            bestDiff = diff;
            bestMatch = candidate;
        }
    }

    if (bestMatch && bestDiff <= 0.015) {
        if (bestMatch.value === 1) {
            whole += 1;
            return String(whole);
        }
        if (bestMatch.value === 0) {
            if (whole > 0) {
                return String(whole);
            }
        } else {
            return (whole > 0 ? String(whole) : '') + bestMatch.symbol;
        }
    }

    return String(Number(value.toFixed(2)));
}

function formatScaleLabel(scale) {
    return formatQuantity(scale) + '×';
}

function isMultipleOf(val, step, tol = 0.02) {
    const ratio = val / step;
    return Math.abs(ratio - Math.round(ratio)) <= tol;
}

function formatUnitLabel(canonical, style, isPlural, originalUnit) {
    const labels = UNIT_LABELS[canonical];
    if (!labels) return originalUnit;
    // Preserve exact abbreviation capitalization if keeping the same unit
    const pair = labels[style] || labels.abbr;
    return isPlural ? pair[1] : pair[0];
}

function adjustMeasure(value, unitToken, unitDef) {
    if (!unitDef) {
        return { value, unit: unitToken };
    }

    if (unitDef.type === 'count') {
        const isPlural = value > 1 + 1e-6;
        return { value, unit: isPlural ? unitDef.plural : unitDef.singular };
    }

    if (unitDef.type === 'volume') {
        const tsp = value * unitDef.factor;
        let target = unitDef.canonical;
        let style = unitDef.style;

        // Step down awkward fractional large units
        if (target === 'gal' && tsp < 768 - 1e-6) {
            target = 'qt';
        }
        if (target === 'qt' && tsp < 192 - 1e-6) {
            target = 'cup';
        }
        if (target === 'pt' && tsp < 96 - 1e-6) {
            target = 'cup';
        }
        if (target === 'cup' && tsp < 12 - 1e-6) {
            // Less than 1/4 cup -> use Tbsp (or tsp if < 1 Tbsp)
            target = tsp >= 3 - 1e-6 ? 'tbsp' : 'tsp';
            style = 'abbr';
        }
        if (target === 'tbsp' && tsp < 3 - 1e-6) {
            target = 'tsp';
        }

        // Step up clean larger units when scaling up
        if (target === 'tsp' && tsp >= 3 - 1e-6 && isMultipleOf(tsp, 1.5)) {
            target = 'tbsp';
        }
        if (target === 'tbsp' && tsp >= 12 - 1e-6 && isMultipleOf(tsp, 12)) {
            target = 'cup';
        }

        const targetFactor = UNIT_DEFS[target].factor;
        const newVal = tsp / targetFactor;
        const isPlural = newVal > 1 + 1e-6;
        const unitLabel = target === unitDef.canonical && style === 'abbr'
            ? unitToken
            : formatUnitLabel(target, style, isPlural, unitToken);

        return { value: newVal, unit: unitLabel };
    }

    if (unitDef.type === 'weight') {
        const oz = value * unitDef.factor;
        let target = unitDef.canonical;
        const style = unitDef.style;

        // Keep 1/2 lb as 1/2 lb; step down smaller fractions (< 8 oz) to oz
        if (target === 'lb' && oz < 8 - 1e-6) {
            target = 'oz';
        }
        // Step up exact half-pound multiples >= 1 lb from oz
        if (target === 'oz' && oz >= 16 - 1e-6 && isMultipleOf(oz, 8)) {
            target = 'lb';
        }

        const targetFactor = UNIT_DEFS[target].factor;
        const newVal = oz / targetFactor;
        const isPlural = newVal > 1 + 1e-6;
        const unitLabel = target === unitDef.canonical && style === 'abbr'
            ? unitToken
            : formatUnitLabel(target, style, isPlural, unitToken);

        return { value: newVal, unit: unitLabel };
    }

    return { value, unit: unitToken };
}

function adjustCountableNoun(rest, value) {
    // Only adjust nouns in the primary clause (before first comma or parenthesis)
    const splitIdx = rest.search(/[,(]/);
    let head = splitIdx === -1 ? rest : rest.slice(0, splitIdx);
    const tail = splitIdx === -1 ? '' : rest.slice(splitIdx);
    const wantPlural = value > 1 + 1e-6;

    for (const [singular, plural] of COUNTABLE_NOUNS) {
        const fromWord = wantPlural ? singular : plural;
        const toWord = wantPlural ? plural : singular;
        const re = new RegExp('\\b' + fromWord + '\\b', 'i');
        if (re.test(head)) {
            head = head.replace(re, (matched) => {
                // Preserve initial capitalization if present
                if (matched[0] === matched[0].toUpperCase()) {
                    return toWord[0].toUpperCase() + toWord.slice(1);
                }
                return toWord;
            });
            break;
        }
    }

    return head + tail;
}

function parseScalableText(text) {
    const match = text.match(LEADING_QTY_RE);
    if (!match) return null;

    const [, leadingWs, rawQty1, rangeSep, rawQty2, afterQty] = match;
    const qty1 = parseQuantity(rawQty1);
    const qty2 = rawQty2 ? parseQuantity(rawQty2) : null;
    if (qty1 === null) return null;

    // Check whether the first word after the quantity is a known unit
    const unitMatch = afterQty.match(/^(\s+)([A-Za-z]+)\.?(?=\s|$|,|\))(.*)$/s);
    let spaceBeforeUnit = '';
    let unitToken = null;
    let unitDef = null;
    let rest = afterQty;

    if (unitMatch) {
        const candidate = unitMatch[2].toLowerCase();
        if (Object.prototype.hasOwnProperty.call(UNIT_DEFS, candidate)) {
            spaceBeforeUnit = unitMatch[1];
            unitToken = unitMatch[2];
            unitDef = UNIT_DEFS[candidate];
            rest = unitMatch[3];
        }
    }

    return {
        original: text,
        leadingWs,
        qty1,
        rangeSep: rangeSep || null,
        qty2,
        spaceBeforeUnit,
        unitToken,
        unitDef,
        rest
    };
}

function applyRounding(val, roundMode) {
    if (roundMode === 'ceil') return Math.ceil(val - 1e-6);
    if (roundMode === 'floor') return Math.max(1, Math.floor(val + 1e-6));
    if (roundMode === 'round') return Math.max(1, Math.round(val));
    return val;
}

function renderScaledText(parsed, scale, roundMode) {
    if (Math.abs(scale - 1) < 1e-6) {
        return parsed.original;
    }

    const scaled1 = parsed.qty1 * scale;

    if (parsed.qty2 !== null) {
        const scaled2 = parsed.qty2 * scale;
        const adj1 = adjustMeasure(scaled1, parsed.unitToken, parsed.unitDef);
        const adj2 = adjustMeasure(scaled2, parsed.unitToken, parsed.unitDef);
        // If range bounds converted to different units, stay in the upper bound's unit
        let v1 = adj1.value;
        let v2 = adj2.value;
        let unit = adj2.unit;
        if (parsed.unitDef && parsed.unitDef.type !== 'count' && adj1.unit !== adj2.unit) {
            const targetKey = adj2.unit.toLowerCase();
            const targetDef = UNIT_DEFS[targetKey];
            if (targetDef) {
                v1 = (scaled1 * parsed.unitDef.factor) / targetDef.factor;
            }
        }
        v1 = applyRounding(v1, roundMode);
        v2 = applyRounding(v2, roundMode);
        const unitPart = unit ? parsed.spaceBeforeUnit + unit : '';
        const rest = unit ? parsed.rest : adjustCountableNoun(parsed.rest, v2);
        return parsed.leadingWs + formatQuantity(v1) + parsed.rangeSep + formatQuantity(v2) + unitPart + rest;
    }

    const adj = adjustMeasure(scaled1, parsed.unitToken, parsed.unitDef);
    const val = applyRounding(adj.value, roundMode);
    const unitPart = adj.unit ? parsed.spaceBeforeUnit + adj.unit : '';
    const rest = adj.unit ? parsed.rest : adjustCountableNoun(parsed.rest, val);
    return parsed.leadingWs + formatQuantity(val) + unitPart + rest;
}

function collectScalableTargets(ingredientEl) {
    const targets = [];

    // 1. Scale leading quantity of each ingredient line (split by <br>)
    const lines = [[]];
    for (const child of Array.from(ingredientEl.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'br') {
            lines.push([]);
        } else {
            lines[lines.length - 1].push(child);
        }
    }

    for (const lineNodes of lines) {
        const firstMeaningful = lineNodes.find(
            n => !(n.nodeType === Node.TEXT_NODE && n.textContent.trim() === '')
        );
        if (firstMeaningful && firstMeaningful.nodeType === Node.TEXT_NODE) {
            const parsed = parseScalableText(firstMeaningful.textContent);
            if (parsed) {
                targets.push({ node: firstMeaningful, parsed, roundMode: null });
            }
        }
    }

    // 2. Scale explicit <span class="qty"> elements anywhere in the recipe
    //    (secondary ingredient amounts, pot/pan sizes in directions, etc.)
    const qtySpans = document.querySelectorAll('span.qty');
    for (const span of qtySpans) {
        const parsed = parseScalableText(span.textContent);
        if (parsed) {
            targets.push({
                node: span,
                parsed,
                roundMode: span.getAttribute('data-round')
            });
        }
    }

    // 3. Also scale Yield: value if present
    const labels = document.querySelectorAll('span.label');
    for (const label of labels) {
        if (label.textContent.trim() === 'Yield:') {
            let next = label.nextSibling;
            while (next && next.nodeType === Node.TEXT_NODE && next.textContent.trim() === '') {
                next = next.nextSibling;
            }
            if (next && next.nodeType === Node.TEXT_NODE) {
                const parsed = parseScalableText(next.textContent);
                if (parsed) {
                    targets.push({ node: next, parsed, roundMode: null });
                }
            }
            break;
        }
    }

    return targets;
}

function initRecipeScaler() {
    try {
        const ingredientEl = document.querySelector('p.ingredient[data-scales]');
        if (!ingredientEl) return;

        const scales = ingredientEl
            .getAttribute('data-scales')
            .split(',')
            .map(s => parseQuantity(s))
            .filter(n => n !== null && n > 0);

        if (scales.length === 0) return;

        const targets = collectScalableTargets(ingredientEl);
        if (targets.length === 0) return;

        // Build preset button bar
        const controls = document.createElement('span');
        controls.className = 'scale-controls';
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label', 'Recipe scale');

        const label = document.createElement('span');
        label.className = 'scale-label';
        label.textContent = 'Scale:';
        controls.appendChild(label);

        const buttons = [];
        const applyScale = (scale) => {
            for (const target of targets) {
                target.node.textContent = renderScaledText(target.parsed, scale, target.roundMode);
            }
            for (const btn of buttons) {
                const isActive = Math.abs(btn.scaleValue - scale) < 1e-6;
                btn.el.classList.toggle('active', isActive);
                btn.el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            }
        };

        for (const scale of scales) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'scale-btn';
            btn.textContent = formatScaleLabel(scale);
            btn.addEventListener('click', () => applyScale(scale));
            controls.appendChild(btn);
            buttons.push({ el: btn, scaleValue: scale });
        }

        // Place controls inline with the "Ingredients:" heading if present
        const prev = ingredientEl.previousElementSibling;
        if (prev && prev.tagName.toLowerCase() === 'h3') {
            const wrapper = document.createElement('div');
            wrapper.className = 'ingredients-header';
            prev.parentNode.insertBefore(wrapper, prev);
            wrapper.appendChild(prev);
            wrapper.appendChild(controls);
        } else {
            ingredientEl.parentNode.insertBefore(controls, ingredientEl);
        }

        // Default to 1x if present, otherwise first preset
        const defaultScale = scales.find(s => Math.abs(s - 1) < 1e-6) ?? scales[0];
        applyScale(defaultScale);
    } catch (e) {
        console.error("Error initializing recipe scaler:", e);
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        parseQuantity,
        formatQuantity,
        formatScaleLabel,
        adjustMeasure,
        adjustCountableNoun,
        parseScalableText,
        renderScaledText,
        applyRounding,
        collectScalableTargets,
        initRecipeScaler,
        setCategoryFromPath
    };
}
})();
