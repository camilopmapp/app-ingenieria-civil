import { registerSW } from 'virtual:pwa-register';

export function registrarSW(): void {
  if (import.meta.env.DEV) return;
  registerSW({ immediate: true });
}
