import { initCat } from "./cat";
(window as any).initBlackCat = () => { (window as any).blackCat = initCat(); return (window as any).blackCat; };
