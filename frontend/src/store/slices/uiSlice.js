import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  sidebarOpen: false,
  activeNavItem: '/dashboard',
  globalLoading: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setSidebarOpen(state, action) {
      state.sidebarOpen = Boolean(action.payload);
    },
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    setActiveNavItem(state, action) {
      if (typeof action.payload === 'string' && action.payload.trim()) {
        state.activeNavItem = action.payload;
      }
    },
    setGlobalLoading(state, action) {
      state.globalLoading = Boolean(action.payload);
    },
  },
});

export const {
  setSidebarOpen,
  toggleSidebar,
  setActiveNavItem,
  setGlobalLoading,
} = uiSlice.actions;

export default uiSlice.reducer;
