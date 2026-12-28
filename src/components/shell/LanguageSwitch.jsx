import { useLanguage, useT } from "../../i18n/language";

// Shows the language a tap changes to. Kept on this phone.
export const LanguageSwitch = ({ className = "" }) => {
	const { lang } = useT();
	const choose = useLanguage((s) => s.choose);
	const toMy = lang === "en";
	return (
		<button
			type="button"
			lang={toMy ? "my" : "en"}
			aria-label={toMy ? "မြန်မာလို ပြောင်းမယ်" : "Switch to English"}
			onClick={() => choose(toMy ? "my" : "en")}
			className={`press h-11 flex-none rounded-field px-2.5 text-[15px] font-semibold text-muted outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}>
			{toMy ? "မြန်မာ" : "EN"}
		</button>
	);
};
