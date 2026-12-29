import { useState } from "react";
import { triggerSoundAlert } from "../../services/soundAlertService";
import { showToast } from "../../utils/toastUtils";

// [play(sound, vendor's name), playing]: on the shop speaker, not on this phone.
export const usePlay = () => {
	const [playing, setPlaying] = useState(false);
	const play = async (sound, title) => {
		setPlaying(true);
		const { success } = await triggerSoundAlert(sound, title);
		setPlaying(false);
		if (!success) showToast.error("Couldn't reach the shop speaker");
	};
	return [play, playing];
};
