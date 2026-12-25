import { PRIVACY } from "../privacy";

// Pillow's story, from what Damian told (2026-12-25). Burmese in both languages, a draft for him to check.
const STORY = [
	"နာမည်က Pillow၊ အခုတော့ အိမ်ရဲ့ သူဌေးက သူ၊ ကိုယ်တွေက သူ့ဝန်ထမ်း",
	"သူ့အကြိုက်ဆုံးဟင်းက Premium dog treat ကို ထမင်းနဲ့နယ်၊ ရေ နည်းနည်းလေး ထည့်ထားတာ၊ ဆိုင်ရဲ့ Menu ထဲမှာတော့ မပါသေးပါဘူး",
	"လူတော သိပ်မတိုးပေမဲ့ Air-con ရှေ့ကိုတော့ အရင်ဆုံး ရောက်တယ်၊ အိမ်တံခါး ဟလိုက်တာနဲ့ အပြေးသမား ဖြစ်သွားပြီး ကားနောက်ခန်းမှာ ထိုင်ခိုင်းရင်တော့ မျက်နှာက ချက်ချင်း ပြောင်းသွားရော",
	"အိမ်ထဲမှာဆို ခြင်္သေ့၊ တခြားခွေးတွေကို ရဲရဲကြီး ဟောင်တယ်၊ တကယ် မျက်နှာချင်းဆိုင် တွေ့ပြီဆိုရင်တော့ အဲဒီခြင်္သေ့က ကိုယ့်နောက်မှာ ပုန်းနေပြီ",
	"အလိုလိုက်လွန်းလို့ ဆိုးနေပြီဆိုတာ သိပါတယ်၊ ဒါပေမဲ့ အဲဒီညနေက ကလေးသေးသေးလေးကို ပြန်တွေးမိတိုင်း treat တစ်ခု ထပ်ကျွေးမိတာပါပဲ",
];

export const AboutPillow = ({ t }) => (
	<main className="page about">
		<h1 className="h mm">{t("about_pillow")}</h1>
		<div className="photo">
			<img src="/pillow-photo.webp" alt="Pillow" width="600" height="1399" />
		</div>
		<article className="card mm" lang="my">
			<p className="lead">ဇန်နဝါရီလရဲ့ ညနေခင်းတစ်ခုမှာ နှာရည်တရွှဲရွှဲနဲ့ ဧည့်သည်သေးသေးလေးတစ်ယောက် ကိုယ့်ဘဝထဲကို ရောက်လာခဲ့တယ်</p>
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
