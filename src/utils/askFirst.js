import { create } from "zustand";

// The question on screen now, or null. ConfirmBox shows it.
export const useQuestion = create(() => ({ question: null }));

export const answer = (yes) => {
	const { question } = useQuestion.getState();
	useQuestion.setState({ question: null });
	question?.resolve(yes);
};

// Our own "are you sure": true for yes, false for Cancel. action: what the yes button says.
export const askFirst = ({ title, message, action }) => {
	answer(false);
	return new Promise((resolve) => useQuestion.setState({ question: { title, message, action, resolve } }));
};
