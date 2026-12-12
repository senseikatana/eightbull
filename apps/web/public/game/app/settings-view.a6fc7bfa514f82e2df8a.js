/*!
 * Eight Ball
 * Copyright (c) 2026 Cliff Pyles
 * Released under the MIT License: https://opensource.org/license/mit
 * Original: https://codepen.io/editor/cliffpyles/pen/01a1fbe8-00be-7f3f-ba5a-04e4faf36552
 */
import { NAME_LIMIT } from "/game/app/settings.65e9856fe1adbbdeb72b.js";
/* ------------------------------------------------------------
   Elements
------------------------------------------------------------ */
const need = (root, selector) => {
    const found = root.querySelector(selector);
    if (!found)
        throw new Error(`index.html is missing ${selector}`);
    return found;
};
const make = (tag, className, text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined)
        element.textContent = text;
    return element;
};
const counter = { next: 0 };
const idFor = (name) => {
    counter.next += 1;
    return `setting-${name}-${counter.next}`;
};
const rowOf = (label, hint) => {
    const row = make("div", "setting");
    const text = make("div", "setting__text");
    text.append(make("span", "setting__label", label));
    if (hint)
        text.append(make("span", "setting__hint", hint));
    row.append(text);
    return row;
};
const toggle = (label, hint, read, write) => {
    const row = rowOf(label, hint);
    const id = idFor("toggle");
    const box = make("input", "switch");
    box.type = "checkbox";
    box.role = "switch";
    box.id = id;
    need(row, ".setting__label").id = `${id}-label`;
    box.setAttribute("aria-labelledby", `${id}-label`);
    const hintElement = row.querySelector(".setting__hint");
    if (hintElement) {
        hintElement.id = `${id}-hint`;
        box.setAttribute("aria-describedby", `${id}-hint`);
    }
    box.addEventListener("change", () => write(box.checked));
    row.dataset.kind = "toggle";
    row.append(box);
    return { row, sync: (settings) => (box.checked = read(settings)) };
};
const choice = (label, hint, options, read, write) => {
    const row = rowOf(label, hint);
    const name = idFor("choice");
    const group = make("div", "segments");
    group.role = "radiogroup";
    group.setAttribute("aria-label", label);
    const inputs = Object.keys(options).map((value) => {
        const option = make("label", "segments__option");
        const input = make("input", "segments__input");
        input.type = "radio";
        input.name = name;
        input.value = value;
        input.addEventListener("change", () => {
            if (input.checked)
                write(value);
        });
        option.append(input, make("span", "segments__text", options[value]));
        group.append(option);
        return input;
    });
    row.dataset.kind = "choice";
    row.append(group);
    return {
        row,
        sync: (settings) => {
            const now = read(settings);
            inputs.forEach((input) => (input.checked = input.value === now));
        }
    };
};
/* ------------------------------------------------------------
   Sheet
------------------------------------------------------------ */
export const openSettingsSheet = (settings, strings, opener) => {
    const sheet = need(document, ".sheet");
    const body = need(sheet, ".sheet__body");
    const reset = need(sheet, ".sheet__reset");
    const text = strings.settings;
    need(sheet, ".sheet__title").textContent = text.title;
    need(sheet, ".sheet__done .key__label").textContent = text.done;
    reset.textContent = text.reset;
    need(sheet, ".sheet__note").textContent = text.resetHint;
    opener.setAttribute("aria-label", strings.controls.settings);
    opener.title = strings.controls.settings;
    opener.setAttribute("aria-haspopup", "dialog");
    const section = (title, fields) => {
        const block = make("section", "sheet__section");
        block.append(make("h3", "sheet__heading", title), ...fields.map((f) => f.row));
        return block;
    };
    const names = [0, 1].map((seat) => {
        const row = make("label", "setting");
        row.dataset.kind = "name";
        const input = make("input", "name-field");
        input.type = "text";
        input.maxLength = NAME_LIMIT;
        input.autocomplete = "off";
        input.spellcheck = false;
        input.placeholder = strings.seats[seat];
        const label = make("span", "setting__label", text.nameLabel(strings.seats[seat]));
        const box = make("span", "setting__text");
        box.append(label);
        row.append(box, input);
        input.addEventListener("input", () => {
            const now = settings.current().names;
            settings.change({
                names: seat === 0 ? [input.value, now[1]] : [now[0], input.value]
            });
        });
        return {
            row,
            sync: (current) => {
                if (document.activeElement !== input)
                    input.value = current.names[seat];
            }
        };
    });
    const rules = text.ruleFields;
    const setRule = (change) => settings.change({ rules: change });
    const ruleFields = [
        toggle(rules.callEight.label, rules.callEight.hint, (s) => s.rules.callEight, (on) => setRule({ callEight: on })),
        choice(rules.ballInHand.label, rules.ballInHand.hint, rules.ballInHand.options, (s) => s.rules.ballInHand, (value) => setRule({ ballInHand: value })),
        choice(rules.eightOnBreak.label, rules.eightOnBreak.hint, rules.eightOnBreak.options, (s) => s.rules.eightOnBreak, (value) => setRule({ eightOnBreak: value })),
        toggle(rules.breakRails.label, rules.breakRails.hint, (s) => s.rules.breakRails, (on) => setRule({ breakRails: on })),
        toggle(rules.railAfterContact.label, rules.railAfterContact.hint, (s) => s.rules.railAfterContact, (on) => setRule({ railAfterContact: on })),
        choice(rules.groups.label, rules.groups.hint, rules.groups.options, (s) => s.rules.groups, (value) => setRule({ groups: value })),
        choice(rules.breaker.label, rules.breaker.hint, rules.breaker.options, (s) => s.rules.breaker, (value) => setRule({ breaker: value }))
    ];
    const assists = text.assistFields;
    const setAssist = (change) => settings.change({ assists: change });
    const assistFields = [
        choice(assists.aimGuide.label, assists.aimGuide.hint, assists.aimGuide.options, (s) => s.assists.aimGuide, (value) => setAssist({ aimGuide: value })),
        toggle(assists.placementGuides.label, assists.placementGuides.hint, (s) => s.assists.placementGuides, (on) => setAssist({ placementGuides: on })),
        toggle(assists.shootingView.label, assists.shootingView.hint, (s) => s.assists.shootingView, (on) => setAssist({ shootingView: on }))
    ];
    const rival = text.opponentFields;
    const opponentFields = [
        choice(rival.difficulty.label, rival.difficulty.hint, rival.difficulty.options, (s) => s.opponent, (value) => settings.change({ opponent: value }))
    ];
    body.replaceChildren(section(text.players, names), section(text.opponent, opponentFields), section(text.rules, ruleFields), section(text.assists, assistFields));
    const fields = [...names, ...opponentFields, ...ruleFields, ...assistFields];
    const sync = (current) => fields.forEach((field) => field.sync(current));
    settings.subscribe(sync);
    sync(settings.current());
    reset.addEventListener("click", () => settings.reset());
    opener.addEventListener("click", () => {
        sync(settings.current());
        sheet.showModal();
        opener.setAttribute("aria-expanded", "true");
    });
    sheet.addEventListener("close", () => {
        opener.setAttribute("aria-expanded", "false");
        opener.focus();
    });
    sheet.addEventListener("click", (event) => {
        if (event.target === sheet)
            sheet.close();
    });
};
