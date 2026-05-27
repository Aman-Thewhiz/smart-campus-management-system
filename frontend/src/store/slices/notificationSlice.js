import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  unreadCount: 0,
  lastChecked: null,
};

const notificationSlice = createSlice({
  name: 'notification',
  initialState,
  reducers: {
    setUnreadCount(state, action) {
      const nextCount = Number(action.payload);
      state.unreadCount = Number.isFinite(nextCount) ? nextCount : 0;
    },
    setLastChecked(state, action) {
      state.lastChecked = action.payload || null;
    },
    resetUnread(state) {
      state.unreadCount = 0;
      state.lastChecked = new Date().toISOString();
    },
  },
});

export const { setUnreadCount, setLastChecked, resetUnread } = notificationSlice.actions;
export default notificationSlice.reducer;
