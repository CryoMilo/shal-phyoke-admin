import { Icon } from "../components/Icon";

// The details a request was sent with, under the cart when the stock count sent it back (approved mockup section 4).
export function ResendDetails({ t, details, onEdit }) {
	const pickup = details.fulfilment === "pickup";
	return (
		<>
			<div className="lbl">{t(pickup ? "resend_pickup" : "resend_delivery")}</div>
			<div className="det">
				<div className="top">
					<span className="ic">
						<Icon name={pickup ? "bag" : "home"} />
					</span>
					<b className="mm">{t(pickup ? "resend_pick" : "deliver")}</b>
					<button type="button" className="mm" onClick={onEdit}>
						{t("name_edit")}
					</button>
				</div>
				<div className="rows">
					<div>
						<span className="mm">{t("name")}</span>
						{details.name}
					</div>
					{details.phone && (
						<div>
							<span className="mm">{t("phone")}</span>
							<em className="num">{details.phone}</em>
						</div>
					)}
					{!pickup && details.address && (
						<div>
							<span className="mm">{t("resend_address")}</span>
							{details.address}
						</div>
					)}
				</div>
			</div>
		</>
	);
}
