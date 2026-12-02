import {createContext} from "react";
export const CheckoutContext=createContext<{block:string|null;at:number|null}>({block:"Segarkan harga",at:null});
