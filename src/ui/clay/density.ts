import { uiScale } from '../../game/config/controlLayout';
import { device } from '../../game/input/inputDevice';

/** Device pixels per CSS pixel of the interface, large windows included. */
export const density = () => Math.max(1, Math.min(3, (window.devicePixelRatio || 1) * uiScale(innerWidth, innerHeight, device.fingerFirst)));
