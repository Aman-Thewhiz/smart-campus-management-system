import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import apiClient from '../lib/apiClient';
import {
  clearCredentials,
  setCredentials,
  updateUser as updateUserAction,
} from '../store/slices/authSlice';
import AuthContext from './authContextValue';

function normalizeUser(rawUser) {
  if (!rawUser) {
    return null;
  }

  const normalized = {
    id: rawUser.id ?? rawUser.userId ?? null,
    name: typeof rawUser.name === 'string' ? rawUser.name.trim() : null,
    email: typeof rawUser.email === 'string' ? rawUser.email.trim().toLowerCase() : null,
    role: typeof rawUser.role === 'string' ? rawUser.role.trim().toLowerCase() : null,
    departmentId: rawUser.departmentId ?? null,
  };

  if (normalized.id == null || !normalized.name || !normalized.email || !normalized.role) {
    return null;
  }

  return normalized;
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, token, isAuthenticated, isLoading } = useSelector((state) => state.auth);

  const meQuery = useQuery({
    queryKey: ['auth', 'me', token],
    queryFn: async () => {
      const response = await apiClient.get('/auth/me');
      return response?.data?.data ?? null;
    },
    enabled: Boolean(token),
    retry: 0,
    refetchOnWindowFocus: false,
    onSuccess: (data) => {
      const normalized = normalizeUser(data);

      if (!normalized) {
        dispatch(clearCredentials());
        navigate('/login', { replace: true });
        return;
      }

      dispatch(
        setCredentials({
          user: normalized,
          token,
        })
      );
    },
    onError: (error) => {
      if (error?.response?.status === 401) {
        dispatch(clearCredentials());
        navigate('/login', { replace: true });
      }
    },
  });

  const login = useCallback(
    async (email, password, role) => {
      const response = await apiClient.post('/auth/login', {
        email: typeof email === 'string' ? email.trim().toLowerCase() : email,
        password,
        role: typeof role === 'string' ? role.trim().toLowerCase() : role,
      });

      const payload = response?.data?.data ?? null;
      const nextToken = payload?.token;
      const nextUser = normalizeUser(payload?.user);

      if (!nextToken || !nextUser) {
        throw new Error('Unexpected login response.');
      }

      dispatch(
        setCredentials({
          user: nextUser,
          token: nextToken,
        })
      );

      return nextUser;
    },
    [dispatch]
  );

  const logout = useCallback(() => {
    dispatch(clearCredentials());
    navigate('/login', { replace: true });
  }, [dispatch, navigate]);

  const updateUser = useCallback(
    (nextUser) => {
      dispatch(updateUserAction(nextUser));
    },
    [dispatch]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isLoading: isLoading || (Boolean(token) && meQuery.isFetching),
      isAuthenticated,
      login,
      logout,
      updateUser,
    }),
    [isAuthenticated, isLoading, login, logout, meQuery.isFetching, token, updateUser, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

