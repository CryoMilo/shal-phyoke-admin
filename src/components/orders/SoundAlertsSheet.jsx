import { useState } from "react";
import { Volume2, Zap, ShoppingCart, Package, PhoneCall, Check, Loader2 } from "lucide-react";
import { AVAILABLE_SOUNDS, triggerSoundAlert } from "../../services/soundAlertService";
import { showToast } from "../../utils/toastUtils";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";

const ICONS = { Zap, ShoppingCart, Package, PhoneCall };

// Voice announcements on the shop speaker (sent over the realtime alert channel).
const SoundAlertsSheet = ({ isOpen, onClose }) => {
	const [playing, setPlaying] = useState(null);
	const [played, setPlayed] = useState(null);

	const play = async (sound) => {
		if (playing) return;
		setPlaying(sound.id);
		try {
			const result = await triggerSoundAlert(sound.id, sound.title);
			if (result?.success) {
				setPlayed(sound.id);
				setTimeout(() => setPlayed((p) => (p === sound.id ? null : p)), 2500);
			} else showToast.error(`Couldn't play ${sound.title}`);
		} catch (err) {
			console.error("Sound trigger error:", err);
			showToast.error("Couldn't reach the speaker");
		} finally {
			setPlaying(null);
		}
	};

	return (
		<Sheet
			open={isOpen}
			onOpenChange={(o) => !o && onClose()}
			title="Sound alerts"
			description="Plays on the shop speaker"
			footer={
				<Button variant="secondary" onClick={onClose}>
					Close
				</Button>
			}>
			{AVAILABLE_SOUNDS.map((sound) => {
				const Icon = ICONS[sound.icon] || Volume2;
				const isPlaying = playing === sound.id;
				const isPlayed = played === sound.id;
				return (
					<div key={sound.id} className="flex min-h-16 items-center gap-3 border-b border-base-200 py-3 last:border-0">
						<span className="flex size-10 flex-none items-center justify-center rounded-field bg-base-200">
							<Icon className="size-5" aria-hidden />
						</span>
						<span className="min-w-0 flex-1">
							<span className="flex items-center gap-2">
								<span className="truncate font-semibold">{sound.title}</span>
								<Badge>{sound.badge}</Badge>
							</span>
							<span className="block truncate text-[13px] text-muted">{sound.subtitle}</span>
						</span>
						<Button
							size="sm"
							variant={isPlayed ? "secondary" : "primary"}
							disabled={!!playing}
							aria-label={`${isPlaying ? "Playing" : isPlayed ? "Played" : "Play"} ${sound.title}`}
							onClick={() => play(sound)}
							className="flex-none gap-1.5">
							{isPlaying ? (
								<Loader2 className="size-4 animate-spin" aria-hidden />
							) : isPlayed ? (
								<Check className="size-4" aria-hidden />
							) : (
								<Volume2 className="size-4" aria-hidden />
							)}
							{isPlaying ? "Playing" : isPlayed ? "Played" : "Play"}
						</Button>
					</div>
				);
			})}
		</Sheet>
	);
};

export default SoundAlertsSheet;
