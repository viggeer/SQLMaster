import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true
});

export function apiErrorMessage(error, fallback = 'Не удалось выполнить запрос.') {
  return error.response?.data?.error?.message ?? fallback;
}
