// No Korean in the English interface: what t() does not know would stay as it is.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

globalThis.localStorage = { options: JSON.stringify({ english: true, version: 2 }) };
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { t } = await import("../page/src/language.js");
const { WORDS } = await import("../page/src/words.js");
const { levelupPopupView } = await import("../page/src/day-logic.js");
const { levelupRewardView } = await import("../page/src/result-logic.js");
const { MARKED, PLAIN, SMALL, giftQuestion, listPriceText } = await import("../page/src/shop-logic.js");
const { profileView } = await import("../page/src/social-logic.js");

const KOREAN = /[\uac00-\ud7a3]/, SOURCES = new URL("../page/src/", import.meta.url);
const english = (text) => assert.doesNotMatch(t(text), KOREAN, text);

/** The texts in quotes, each with a number for what is filled in. */
function* texts(source) {
    const code = /\/\/.*|\/\*[^]*?\*\/|(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
    for (const [, , text] of source.matchAll(code)) {
        if (KOREAN.test(text ?? "")) yield text.replaceAll("\\n", "\n").replaceAll("${MARKED}", MARKED)
            .replaceAll("${PLAIN}", PLAIN).replaceAll("${SMALL}", SMALL).replace(/\$\{[^}]*\}/g, "7");
    }
}

// Parts of the texts in the next test; a font; what a report says to the operators.
const APART = [/레벨업으로/, /지급되었습니다/, /사용하시겠습니까/, /사용이 (불)?가능합니다/, /동안 내공을/, /중복 사용하면/,
               /사용 중인 선물은/, /^월 7$/, /^부터$/, /님께서는@/, /세\//, /  \|  /, /^Aa가$/, /^굴림$/,
               /^(욕설|매매 유도|상업성 광고|불건전 대화)$/];

test("every text of the program has an English one", () => {
    for (const file of readdirSync(SOURCES)) {
        if (!file.endsWith(".js") || file === "english.js" || file === "words.js") continue;
        for (const text of texts(readFileSync(new URL(file, SOURCES), "utf8"))) {
            if (!APART.some((part) => part.test(text))) english(text);
        }
    }
    for (const words of Object.values(WORDS)) for (const [text] of words) text.split("|").forEach(english);
});

test("so have those that are put together", () => {
    for (const items of [[], ["플러스방장"], ["플러스방장", "넥스트"]].map((names) => names.map(t))) {
        english(levelupPopupView(items, 50).markup);
        english(levelupRewardView(items, 50).sentence);
        english(levelupRewardView(items, 50).header);
    }
    for (const code of ["PF0HT10021H003", "PF0HT10004D007"]) for (const used of [false, true]) {
        for (const refused of [false, true]) english(giftQuestion({ code, name: "무제한 홀드", period: "5시간" }, { used, refused }));
    }
    for (const price of [{ price: 9900, monthly: true }, { price: 1500, currency: "TP" }, { price: 1500, currency: "WON" }]) {
        english(listPriceText([price]));
        english(listPriceText([price, price]));
    }
    for (const gender of ["F", "M", ""]) {
        const { ageSex, matchRecord } = profileView({ basic: { age: 20, gender, wins: 3, losses: 4 } });
        english(ageSex);
        english(matchRecord);
    }
    for (const end of ["하기가 가능하지만 초인이 되기전에 사용을 하셔야 합니다.", "이 불가능합니다."]) {
        english(`※${PLAIN}bob${SMALL}님께서는${PLAIN}${t("초인(상)")}${SMALL}등급으로 선물${end}`);
    }
    for (const sex of ["여", "남"]) english(`bob  |  ${sex}  |  고수(하)  |  12000  |  34전`);
    english("게임방에서 3전 1승 0무 2패, 내공 -5점을 기록하셨습니다.");
    assert.equal(t("[bob]님이 귓말거부상대에 추가되었습니다."), "[bob] was added to your blocked list.");
    assert.equal(t(`${MARKED}무제한 홀드${PLAIN}을(를) 사용하시겠습니까?`), `${PLAIN}Use ${MARKED}Unlimited hold${PLAIN}?`);
});
