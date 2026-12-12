import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/employees";
import { showToast } from "../utils/toastUtils";

// Only our own writes change these, and they refresh them, so 5 minutes is fresh enough.
const FIVE_MIN = 300_000;

export const employeeKeys = {
	all: ["employees"],
	one: (id) => ["employees", "one", id],
	me: ["employees", "me"],
	directory: ["employees", "directory"],
	attention: ["employees", "attention"],
	photos: (paths) => ["employees", "photos", paths],
	timeOff: (month) => ["timeOff", "month", month],
	waiting: ["timeOff", "waiting"],
	personTimeOff: (id) => ["timeOff", "person", id],
	documents: (id) => ["documents", id],
	advances: (month, id) => ["advances", month, id ?? "all"],
	payTrips: (month, id) => ["trips", "pay", month, id ?? "all"],
	payslips: (month) => ["payslips", "month", month],
	personPayslips: (id) => ["payslips", "person", id],
	payslip: (id) => ["payslips", "one", id],
};

export const useEmployees = () => useQuery({ queryKey: employeeKeys.all, queryFn: api.listEmployees, staleTime: FIVE_MIN });
export const useEmployee = (id) => useQuery({ queryKey: employeeKeys.one(id), queryFn: () => api.getEmployee(id), enabled: !!id });
export const useMyEmployee = () => useQuery({ queryKey: employeeKeys.me, queryFn: api.getMyEmployee, staleTime: FIVE_MIN });
export const useStaffDirectory = () => useQuery({ queryKey: employeeKeys.directory, queryFn: api.listStaffDirectory, staleTime: FIVE_MIN });
export const useAttention = ({ enabled = true } = {}) =>
	useQuery({ queryKey: employeeKeys.attention, queryFn: api.listAttention, staleTime: FIVE_MIN, enabled });

// { path: signedUrl } for the photos on screen; refreshed before the hour runs out.
export const usePhotoUrls = (paths) => {
	const key = [...new Set(paths.filter(Boolean))].sort();
	return useQuery({ queryKey: employeeKeys.photos(key), queryFn: () => api.signPhotos(key), staleTime: 50 * 60_000, enabled: key.length > 0 }).data ?? {};
};

export const useTimeOff = (month) => useQuery({ queryKey: employeeKeys.timeOff(month), queryFn: () => api.listTimeOff(month) });
export const useWaitingTimeOff = ({ enabled = true } = {}) =>
	useQuery({ queryKey: employeeKeys.waiting, queryFn: api.listWaitingTimeOff, enabled });
export const usePersonTimeOff = (id) => useQuery({ queryKey: employeeKeys.personTimeOff(id), queryFn: () => api.listEmployeeTimeOff(id), enabled: !!id });
export const useDocuments = (id) => useQuery({ queryKey: employeeKeys.documents(id), queryFn: () => api.listDocuments(id), enabled: !!id });
export const useAdvances = (month, id) => useQuery({ queryKey: employeeKeys.advances(month, id), queryFn: () => api.listAdvances(month, id) });
export const usePayTrips = (month, id) =>
	useQuery({ queryKey: employeeKeys.payTrips(month, id), queryFn: () => api.listMonthTripsForPay(month, id), enabled: id !== null });
export const usePayslips = (month) => useQuery({ queryKey: employeeKeys.payslips(month), queryFn: () => api.listPayslips(month) });
export const usePersonPayslips = (id) =>
	useQuery({ queryKey: employeeKeys.personPayslips(id), queryFn: () => api.listEmployeePayslips(id), enabled: !!id });
export const usePayslip = (id) => useQuery({ queryKey: employeeKeys.payslip(id), queryFn: () => api.getPayslip(id), enabled: !!id });

// One write helper: toast, then refresh the given key prefixes.
const useWrite = (mutationFn, success, prefixes) => {
	const client = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: (data, vars) => {
			const msg = typeof success === "function" ? success(data, vars) : success;
			if (msg) showToast.success(msg);
			return Promise.all(prefixes.map((p) => client.invalidateQueries({ queryKey: [p] })));
		},
	});
};

export const useCreateEmployee = () =>
	useWrite(
		({ employee, username, pin }) => api.createEmployee(employee, username, pin),
		(d) => (d.account ? `Employee added: ${d.employee.name}. Sign-in: ${d.account.username}` : `Employee added: ${d.employee.name}`),
		["employees", "accounts"]
	);
export const useUpdateEmployee = () => useWrite(({ id, updates }) => api.updateEmployee(id, updates), (d) => `Saved: ${d.name}`, ["employees"]);
export const useLinkAccount = () =>
	useWrite(({ id, username, pin }) => api.linkEmployeeAccount(id, username, pin), (d) => `Sign-in created: ${d.username}`, ["accounts", "employees"]);
export const useUploadPhoto = () =>
	useWrite(({ id, file, own }) => api.uploadPhoto(id, file, { own }), "Photo updated", ["employees"]);

const TIME = ["timeOff", "employees", "payslips"];
export const useAddTimeOff = () => useWrite(api.addTimeOff, "Time off added", TIME);
export const useRequestDayOff = () => useWrite(api.requestDayOff, "Sent. Waiting for the shop", TIME);
export const useDecideRequest = () =>
	useWrite(({ row, ...d }) => api.decideRequest(row, d), (_d, v) => (v.status === "approved" ? "Approved" : "Declined"), TIME);
export const useSetDeducted = () => useWrite(({ id, deducted }) => api.setDeducted(id, deducted), null, TIME);
export const useDeleteTimeOff = () => useWrite(api.deleteTimeOff, "Removed", TIME);

export const useUploadDocument = () => useWrite(api.uploadDocument, "Document saved", ["documents", "employees"]);

export const useAddAdvance = () => useWrite(api.addAdvance, "Advance recorded", ["advances", "payslips"]);
export const useDeleteAdvance = () => useWrite(api.deleteAdvance, "Advance removed", ["advances", "payslips"]);

export const useSavePayslip = () =>
	useWrite(api.savePayslip, (_d, v) => (v.id ? "Payslip saved" : "Payslip generated"), ["payslips"]);
export const useMarkPaid = () => useWrite(api.markPayslipPaid, "Paid. That month's trips are cleared", ["payslips", "trips"]);
