import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/employees";
import { showToast } from "../utils/toastUtils";

// Only our own writes change these, and they refresh them, so 5 minutes is fresh enough.
const FIVE_MIN = 300_000;

export const employeeKeys = { all: ["employees"], absences: (month) => ["absences", month ?? "all"] };

export const useEmployees = () => useQuery({ queryKey: employeeKeys.all, queryFn: api.listEmployees, staleTime: FIVE_MIN });

export const useAbsences = (month) =>
	useQuery({ queryKey: employeeKeys.absences(month), queryFn: () => api.listAbsences(month), staleTime: FIVE_MIN });

// Employee writes also change their PIN sign-in accounts.
const useEmployeeWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (data, vars) => {
			showToast.success(success(data, vars));
			client.invalidateQueries({ queryKey: ["accounts"] });
			return client.invalidateQueries({ queryKey: employeeKeys.all });
		},
	});
};

export const useCreateEmployee = () =>
	useEmployeeWrite(
		({ employee, username }) => api.createEmployee(employee, username),
		(d) => (d.account ? `Employee added: ${d.employee.name}. Sign-in: ${d.account.username}` : `Employee added: ${d.employee.name}`)
	);
export const useUpdateEmployee = () =>
	useEmployeeWrite(({ id, updates }) => api.updateEmployee(id, updates), (d) => `Employee updated: ${d.name}`);
export const useDeleteEmployee = () =>
	useEmployeeWrite(({ id }) => api.deleteEmployee(id), (_d, { name }) => `Employee removed: ${name || "Employee"}`);

const useAbsenceWrite = (mutationFn, success) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => {
			showToast.success(success);
			return client.invalidateQueries({ queryKey: ["absences"] });
		},
	});
};

export const useAddAbsence = () => useAbsenceWrite(api.addAbsence, "Absence recorded");
export const useUpdateAbsence = () => useAbsenceWrite(({ id, updates }) => api.updateAbsence(id, updates), "Absence updated");
export const useDeleteAbsence = () => useAbsenceWrite(api.deleteAbsence, "Absence removed");
