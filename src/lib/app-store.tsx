import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";

import { apiClient, getAdminToken, getStoredToken, setAdminToken, setStoredToken } from "./api-client";
import {
  type CustomRequest,
  type Order,
  type OrderStatus,
  type Product,
  type RequestStatus,
  type SiteSettings,
  withHeroDefaults,
  type User,
} from "./catalog";

type NewOrder = Pick<Order, "productId" | "planName" | "projectName" | "telegram">;
type NewRequest = Pick<CustomRequest, "type" | "title" | "details" | "budget" | "telegram">;

interface AppStore {
  products: Product[];
  orders: Order[];
  requests: CustomRequest[];
  settings: SiteSettings;
  user: User | null;
  isAdmin: boolean;
  adminReady: boolean;
  adminOrders: Order[];
  adminRequests: CustomRequest[];
  /** Main admin username (server env) or the email of an account with the admin role. */
  adminLogin: (usernameOrEmail: string, password: string) => Promise<string | null>;
  adminSignOut: () => void;
  /** False until the saved sign-in has been checked in the browser. */
  authReady: boolean;
  /** Product slug to return to after sign-in */
  returnTo: string | null;
  login: (email: string, password: string) => Promise<string | null>;
  /** Starts sign-up; Brevo emails a 6-digit code. Returns the verification id or an error. */
  register: (name: string, email: string, password: string) => Promise<{ verificationId?: string; error?: string }>;
  verifyRegistration: (verificationId: string, code: string) => Promise<string | null>;
  resendRegistration: (verificationId: string) => Promise<string | null>;
  /** Emails a 6-digit reset code. */
  requestPasswordReset: (email: string) => Promise<{ verificationId?: string; error?: string }>;
  resetPassword: (verificationId: string, code: string, password: string) => Promise<string | null>;
  resendPasswordReset: (verificationId: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  setReturnTo: (slug: string | null) => void;
  placeOrder: (input: NewOrder) => Promise<boolean>;
  submitRequest: (input: NewRequest) => Promise<boolean>;
  saveProduct: (product: Product) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  setOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  setRequestStatus: (id: string, status: RequestStatus) => Promise<void>;
  updateSettings: (patch: Partial<SiteSettings>) => Promise<boolean>;
  /** Saves the customer's BotFather token for their order; returns the masked hint or null. */
  connectBot: (orderId: string, token: string) => Promise<string | null>;
  /** Admin only: reads the full token for an order. */
  revealBotToken: (orderId: string) => Promise<string | null>;
}

const NO_ORDERS: Order[] = [];
const NO_REQUESTS: CustomRequest[] = [];
const rootApi = getRouteApi("__root__");
const AppStoreContext = createContext<AppStore | null>(null);

const fail = (msg: string, err?: { message: string } | null) => {
  if (err) console.error(err.message);
  toast.error(msg);
};

const errMsg = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const publicData = rootApi.useLoaderData();
  const [user, setUser] = useState<User | null>(null);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [envAdmin, setEnvAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const isAdmin = envAdmin || userIsAdmin;

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const tasks: Promise<void>[] = [];
      if (getStoredToken()) {
        tasks.push(
          apiClient.me().then(
            (r) => { if (!cancelled) { setUser(r.user); setUserIsAdmin(r.isAdmin); } },
            () => { if (!cancelled) setStoredToken(null); },
          ),
        );
      }
      if (getAdminToken()) {
        tasks.push(
          apiClient.adminMe().then(
            () => { if (!cancelled) setEnvAdmin(true); },
            () => { setAdminToken(null); },
          ),
        );
      }
      await Promise.all(tasks);
      if (!cancelled) setAuthReady(true);
    };
    void check();
    const expired = () => setEnvAdmin(false);
    window.addEventListener("botforge-admin-expired", expired);
    return () => {
      cancelled = true;
      window.removeEventListener("botforge-admin-expired", expired);
    };
  }, []);

  const uid = user?.id;
  const ordersQ = useQuery({
    queryKey: ["mine", "orders", uid],
    enabled: !!uid,
    queryFn: async () => (await apiClient.getOrders()).orders,
  });
  const requestsQ = useQuery({
    queryKey: ["mine", "requests", uid],
    enabled: !!uid,
    queryFn: async () => (await apiClient.getRequests()).requests,
  });
  // Admins also see hidden products.
  const allProductsQ = useQuery({
    queryKey: ["admin", "all-products"],
    enabled: isAdmin,
    queryFn: async () => (await apiClient.getAdminProducts()).products,
  });
  const adminOrdersQ = useQuery({
    queryKey: ["admin", "orders"],
    enabled: isAdmin,
    queryFn: async () => (await apiClient.getAdminOrders()).orders,
  });
  const adminRequestsQ = useQuery({
    queryKey: ["admin", "requests"],
    enabled: isAdmin,
    queryFn: async () => (await apiClient.getAdminRequests()).requests,
  });

  const refreshPublic = useCallback(async () => {
    await Promise.all([router.invalidate(), queryClient.invalidateQueries({ queryKey: ["admin", "all-products"] })]);
  }, [router, queryClient]);
  const refreshMine = useCallback(
    (what: "orders" | "requests") =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mine", what] }),
        queryClient.invalidateQueries({ queryKey: ["admin", what] }),
      ]),
    [queryClient],
  );

  const products = (isAdmin ? allProductsQ.data : undefined) ?? publicData.products;
  // Stable references: a new array or object here would re-render every page on each update.
  const settings = useMemo(() => withHeroDefaults(publicData.settings), [publicData.settings]);
  const orders = ordersQ.data ?? NO_ORDERS;
  const requests = requestsQ.data ?? NO_REQUESTS;

  const value = useMemo<AppStore>(
    () => {
      const signIn = (token: string, u: User, admin: boolean) => {
        setStoredToken(token);
        setUser(u);
        setUserIsAdmin(admin);
      };
      return {
      products,
      orders,
      requests,
      settings,
      user,
      isAdmin,
      adminReady: authReady,
      adminOrders: isAdmin ? adminOrdersQ.data ?? NO_ORDERS : NO_ORDERS,
      adminRequests: isAdmin ? adminRequestsQ.data ?? NO_REQUESTS : NO_REQUESTS,
      adminLogin: async (usernameOrEmail, password) => {
        const id = usernameOrEmail.trim();
        try {
          if (id.includes("@")) {
            const r = await apiClient.login({ email: id, password });
            signIn(r.token, r.user, r.isAdmin);
            return r.isAdmin ? null : "This account does not have admin access.";
          }
          const { token } = await apiClient.adminLogin({ username: id, password });
          setAdminToken(token);
          setEnvAdmin(true);
          return null;
        } catch (err) {
          return errMsg(err, "Could not sign in");
        }
      },
      adminSignOut: () => {
        setAdminToken(null);
        setEnvAdmin(false);
        queryClient.removeQueries({ queryKey: ["admin"] });
        if (userIsAdmin) {
          setStoredToken(null);
          setUser(null);
          setUserIsAdmin(false);
          queryClient.removeQueries({ queryKey: ["mine"] });
        }
      },
      authReady,
      returnTo,
      setReturnTo,
      login: async (email, password) => {
        try {
          const r = await apiClient.login({ email: email.trim(), password });
          signIn(r.token, r.user, r.isAdmin);
          return null;
        } catch (err) {
          return errMsg(err, "Wrong email or password");
        }
      },
      register: async (name, email, password) => {
        try {
          const r = await apiClient.register({ name, email: email.trim(), password });
          return { verificationId: r.verificationId };
        } catch (err) {
          return { error: errMsg(err, "Could not start sign-up") };
        }
      },
      verifyRegistration: async (verificationId, code) => {
        try {
          const r = await apiClient.verifyRegistration({ verificationId, code });
          signIn(r.token, r.user, r.isAdmin);
          return null;
        } catch (err) {
          return errMsg(err, "Wrong or expired code");
        }
      },
      resendRegistration: async (verificationId) => {
        try {
          await apiClient.resendRegistration(verificationId);
          return null;
        } catch (err) {
          return errMsg(err, "Could not resend the code");
        }
      },
      requestPasswordReset: async (email) => {
        try {
          const r = await apiClient.requestPasswordReset(email);
          return { verificationId: r.verificationId };
        } catch (err) {
          return { error: errMsg(err, "Could not send the code") };
        }
      },
      resetPassword: async (verificationId, code, password) => {
        try {
          await apiClient.resetPassword({ verificationId, code, password });
          return null;
        } catch (err) {
          return errMsg(err, "Wrong or expired code");
        }
      },
      resendPasswordReset: async (verificationId) => {
        try {
          await apiClient.resendPasswordReset(verificationId);
          return null;
        } catch (err) {
          return errMsg(err, "Could not resend the code");
        }
      },
      signOut: async () => {
        await queryClient.cancelQueries({ queryKey: ["mine"] });
        queryClient.removeQueries({ queryKey: ["mine"] });
        if (!envAdmin) queryClient.removeQueries({ queryKey: ["admin"] });
        setStoredToken(null);
        setUser(null);
        setUserIsAdmin(false);
      },
      placeOrder: async (input) => {
        if (!user) return false;
        try {
          const { checkoutUrl } = await apiClient.placeOrder(input);
          if (checkoutUrl) {
            window.location.assign(checkoutUrl);
            return true;
          }
          await refreshMine("orders");
          return true;
        } catch (err) {
          fail("Could not place the order. Please try again.", err instanceof Error ? err : null);
          return false;
        }
      },
      submitRequest: async (input) => {
        if (!user) return false;
        try {
          await apiClient.submitRequest(input);
          await refreshMine("requests");
          return true;
        } catch (err) {
          fail("Could not send your request. Please try again.", err instanceof Error ? err : null);
          return false;
        }
      },
      saveProduct: async (product) => {
        const index = products.findIndex((p) => p.id === product.id);
        const sort = index >= 0 ? index : -Date.now() % 1_000_000;
        try {
          await apiClient.saveProduct(product, sort);
          await refreshPublic();
          return true;
        } catch (err) {
          fail(errMsg(err, "Could not save the product."), err instanceof Error ? err : null);
          return false;
        }
      },
      deleteProduct: async (id) => {
        try {
          await apiClient.deleteProduct(id);
          await refreshPublic();
          return true;
        } catch (err) {
          fail("Could not delete the product.", err instanceof Error ? err : null);
          return false;
        }
      },
      setOrderStatus: async (id, status) => {
        try {
          await apiClient.setOrderStatus(id, status);
          await refreshMine("orders");
        } catch (err) {
          fail("Could not update the order.", err instanceof Error ? err : null);
        }
      },
      setRequestStatus: async (id, status) => {
        try {
          await apiClient.setRequestStatus(id, status);
          await refreshMine("requests");
        } catch (err) {
          fail("Could not update the request.", err instanceof Error ? err : null);
        }
      },
      updateSettings: async (patch) => {
        try {
          await apiClient.updateSettings(patch);
          await refreshPublic();
          return true;
        } catch (err) {
          fail("Could not save the site text.", err instanceof Error ? err : null);
          return false;
        }
      },
      connectBot: async (orderId, token) => {
        try {
          const { hint } = await apiClient.setBotToken(orderId, token.trim());
          await refreshMine("orders");
          return hint;
        } catch (err) {
          const msg =
            err instanceof Error && err.message.includes("BotFather")
              ? "That doesn't look like a BotFather token."
              : "Could not save the token.";
          fail(msg, err instanceof Error ? err : null);
          return null;
        }
      },
      revealBotToken: async (orderId) => {
        try {
          return (await apiClient.getBotToken(orderId)).token;
        } catch (err) {
          fail("Could not load the token.", err instanceof Error ? err : null);
          return null;
        }
      },
    };
    },
    [products, orders, requests, settings, user, isAdmin, envAdmin, userIsAdmin, adminOrdersQ.data, adminRequestsQ.data, authReady, returnTo, queryClient, refreshMine, refreshPublic],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore() {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppStoreProvider");
  return ctx;
}
