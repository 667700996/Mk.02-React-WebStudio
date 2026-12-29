export const THEME_STORAGE_KEY = 'theme';
export const MOTION_STORAGE_KEY = 'motion';

/**
 * Runs before first paint (inlined in <head>) so the stored theme never flashes and paused motion never starts,
 * and marks the document as JS-capable so reveal styles only apply when they can resolve.
 */
export const themeInitScript = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark')d.dataset.theme=t;if(localStorage.getItem('${MOTION_STORAGE_KEY}')==='paused')d.dataset.motion='paused'}catch(e){}})()`;
