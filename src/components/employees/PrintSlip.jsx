import { usePrintPayslip } from "../../queries/employees";
import { Button } from "../ui/Button";

// Prints a saved payslip on the shop's thermal printer.
const PrintSlip = ({ id, size = "sm" }) => {
	const print = usePrintPayslip();
	return (
		<Button size={size} variant="outline" loading={print.isPending} onClick={() => print.mutate(id)}>
			Print slip
		</Button>
	);
};

export default PrintSlip;
