import { initCat } from "./cat";
(window as any).initBlackCat = (o?: any) => { (window as any).blackCat = initCat(o); return (window as any).blackCat; };
