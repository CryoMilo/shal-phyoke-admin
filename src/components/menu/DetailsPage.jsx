import { useFormContext } from "react-hook-form";
import { Field } from "../ui/Field";
import { useMenuItemEditor } from "./useMenuItemEditor";
import SubPage from "./SubPage";

const Check = ({ label, hint, ...props }) => (
	<label className="flex cursor-pointer items-start gap-3 py-2">
		<input type="checkbox" className="checkbox checkbox-primary mt-0.5" {...props} />
		<span>
			<span className="block text-[15px]">{label}</span>
			{hint && <span className="block text-xs text-muted">{hint}</span>}
		</span>
	</label>
);

// The dish's less-used fields. Taste profile and sensitive ingredients are gone from the form; their stored values stay.
const DetailsPage = () => {
	const { archived } = useMenuItemEditor();
	const { register } = useFormContext();
	return (
		<SubPage title="More details">
			<fieldset disabled={archived} className="min-w-0 rounded-box bg-base-100 p-4 shadow-card">
				<Field label="Thai name" {...register("name_thai")} />
				<Field label="Description" id="dish-description">
					<textarea
						id="dish-description"
						rows={3}
						className="w-full rounded-field border border-base-300 bg-base-100 px-3 py-2.5 text-[15px] outline-none focus:border-primary focus:ring-3 focus:ring-primary/25"
						{...register("description")}
					/>
				</Field>
				<Field label="Search words" hint="Other names staff might type, separated by commas" {...register("aliases")} />
				<Check label="Vegan" {...register("is_vegan")} />
				<Check label="Must have an add-on" hint="POS makes staff pick an extra for it" {...register("requires_addon")} />
			</fieldset>
		</SubPage>
	);
};

export default DetailsPage;
