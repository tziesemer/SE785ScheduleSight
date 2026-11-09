import { create } from "zustand";

const TOKEN_KEY = "authToken";
const ACCOUNT_KEY = "authAccount";

function readSavedAccount() {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const useAuthStore = create((set) => ({
  account: readSavedAccount(),
  token: localStorage.getItem(TOKEN_KEY),

  login: (account, token) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    set({ account, token });
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
    set({ account: null, token: null });
  }
}));

export default useAuthStore;
