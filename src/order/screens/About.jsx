import { PRIVACY } from "../privacy";

// Pillow's story, from what Damian told (2026-12-25). Burmese in both languages, a draft for him to check.
const STORY = [
	"အရမ်းသေးသေးလေးပါ၊ နှာရည်လေးကလည်း တရွှဲရွှဲနဲ့၊ အဲဒီညနေက ဒီလောက်သေးတဲ့ ကလေးလေးက ကိုယ့်ဘဝထဲမှာ ဒီလောက်ကြီးတဲ့ နေရာကို ယူသွားမယ်လို့ မထင်ခဲ့မိဘူး",
	"Pillow အကြိုက်ဆုံးက Premium dog treat လေးကို ထမင်းနဲ့နယ်၊ ရေလေး နည်းနည်းထည့်ထားတာ၊ အဲဒါလေး တစ်ပန်းကန်ဆို ပျော်နေပြီ",
	"လူတောသိပ်မတိုးဘူး၊ Air-con အေးအေးလေးနဲ့ ငြိမ်ငြိမ်လေး နေရတာကို ချစ်တယ်၊ ဒါပေမဲ့ အိမ်ပြင်ကို ပြေးထွက်ဖို့ဆိုရင်တော့ အမြဲ အဆင်သင့်ပဲ၊ ကားနောက်ခန်းမှာ ထိုင်ရတာကျတော့ လုံးဝ မကြိုက်ဘူး",
	"အိမ်ထဲကနေဆို တခြားခွေးတွေကို ရဲရဲတင်းတင်း ဟောင်တတ်တယ်၊ တကယ် မျက်နှာချင်းဆိုင် တွေ့ပြီဆိုတော့ အကြောက်ဆုံးက သူပဲ",
	"အဲဒီညနေက နှာရည်တရွှဲရွှဲနဲ့ ကလေးလေးက အခုတော့ အလိုလိုက်ခံရတဲ့ အိမ်ရဲ့ ဘေဘီလေး ဖြစ်နေပြီ",
];

export const AboutPillow = ({ t }) => (
	<main className="page about">
		<h1 className="h mm">{t("about_pillow")}</h1>
		<div className="photo">
			<img src="/pillow-photo.webp" alt="Pillow" width="600" height="1399" />
		</div>
		<article className="card mm" lang="my">
			<p className="lead">ဇန်နဝါရီလရဲ့ ညနေခင်းတစ်ခုမှာ Pillow က ကိုယ့်ဘဝထဲကို ရောက်လာခဲ့တယ်</p>
			{STORY.map((p) => (
				<p key={p}>{p}</p>
			))}
			<p className="lead">ဒီ App ထဲမှာ တွေ့နေရတဲ့ Pillow ဆိုတာ သူပါပဲ</p>
		</article>
	</main>
);

export const Privacy = ({ t, lang }) => {
	const { updated, intro, parts } = PRIVACY[lang];
	return (
		<main className="page privacy">
			<h1 className="h mm">{t("privacy")}</h1>
			<p className="sub mm">{updated}</p>
			<article className="card mm">
				<p>{intro}</p>
				{parts.map((p) => (
					<section key={p.title}>
						<h2>{p.title}</h2>
						{p.text && <p>{p.text}</p>}
						{p.list && (
							<ul>
								{p.list.map((l) => (
									<li key={l}>{l}</li>
								))}
							</ul>
						)}
					</section>
				))}
			</article>
		</main>
	);
};
