import axios from 'axios';

export const API_TIMEOUT_MS = 6000;

export const http = axios.create({
  baseURL: '/api',
  timeout: API_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});
