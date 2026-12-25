import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "../api/customers";
import { useDebouncedValue } from "../hooks/useDebouncedValue";

export const customerKeys = {
	all: ["customers"],
	search: (q) => ["customers", "search", q],
	list: (filters) => ["customers", "list", filters],
	overview: ["customers", "overview"],
	active: ["customers", "active"],
	orders: (id) => ["customers", "orders", id],
	lookAlikes: ["customers", "look-alikes"],
	coupons: (id) => ["customers", "coupons", id],
};

// POS autocomplete, 300 ms after typing stops.
export const useCustomerSearch = (query) => {
	const q = useDebouncedValue(query?.trim() ?? "", 300);
	return useQuery({ queryKey: customerKeys.search(q), queryFn: () => api.searchCustomers(q), enabled: q.length >= 1 });
};

export const nextCustomerOffset = (lastPage, pages) =>
	lastPage.length === api.CUSTOMER_PAGE ? pages.length * api.CUSTOMER_PAGE : undefined;

// filters: { search, sortBy, onlyRepeat, onlyApp }; 50 a page.
export const useCustomers = (filters) =>
	useInfiniteQuery({
		queryKey: customerKeys.list(filters),
		queryFn: ({ pageParam }) => api.listCustomers({ ...filters, offset: pageParam }),
		initialPageParam: 0,
		getNextPageParam: nextCustomerOffset,
	});

export const useCustomerOverview = () => useQuery({ queryKey: customerKeys.overview, queryFn: api.getCustomerOverview });

export const useCustomerOrders = (id) =>
	useQuery({ queryKey: customerKeys.orders(id), queryFn: () => api.listCustomerOrders(id), enabled: !!id });

export const useActiveCustomerCount = () => useQuery({ queryKey: customerKeys.active, queryFn: () => api.countActiveCustomers(30) });

export const useUpdateCustomer = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ id, data }) => api.updateCustomer(id, data),
		onSuccess: () => client.invalidateQueries({ queryKey: customerKeys.all }),
	});
};

export const useLookAlikes = (enabled) => useQuery({ queryKey: customerKeys.lookAlikes, queryFn: api.listLookAlikes, enabled });

export const useNotSame = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ a, b }) => api.markNotSame(a, b),
		onSuccess: () => client.invalidateQueries({ queryKey: customerKeys.lookAlikes }),
	});
};

// Resolves to the merged customer, fresh from the database.
export const useMergeCustomers = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: async ({ a, b, nameFrom }) => api.getCustomer(await api.mergeCustomers(a, b, nameFrom)),
		onSuccess: () => client.invalidateQueries({ queryKey: customerKeys.all }),
	});
};

export const useCustomerCoupons = (id, enabled) =>
	useQuery({ queryKey: customerKeys.coupons(id), queryFn: () => api.listCustomerCoupons(id), enabled: !!id && enabled });

export const useGiveCoupon = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ customerId, ...coupon }) => api.giveCoupon(customerId, coupon),
		onSuccess: (_, { customerId }) => client.invalidateQueries({ queryKey: customerKeys.coupons(customerId) }),
	});
};

export const useLinkMessenger = () => {
	const client = useQueryClient();
	return useMutation({
		mutationFn: ({ customerId, psid }) => api.linkMessenger(customerId, psid),
		onSuccess: () => client.invalidateQueries({ queryKey: customerKeys.all }),
	});
};
