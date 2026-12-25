/** Runs before first paint to avoid a flash of the wrong theme. */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem('mvs:theme'))}catch(e){}document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'`;
