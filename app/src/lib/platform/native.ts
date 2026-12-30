/** Only the explicitly selected native Vite build uses the Tauri shell. */
export const isNativeBuild = import.meta.env.MODE === "native";
