import { useState } from "react";
import { decodeProfile, PROFILE_KEY, validateProfile, type UsageProfile } from "./model.ts";
export function useProfile(){
  const [profile,setProfile]=useState<UsageProfile|null>(()=>{try{return decodeProfile(localStorage.getItem(PROFILE_KEY));}catch{return null;}});
  const [persisted,setPersisted]=useState(true);
  const save=(p:UsageProfile)=>{
    const valid=validateProfile(p);if(!valid)return false;
    setProfile(valid);
    try{localStorage.setItem(PROFILE_KEY,JSON.stringify(valid));setPersisted(true);}catch{setPersisted(false);}
    return true;
  };
  const clear=()=>{setProfile(null);try{localStorage.removeItem(PROFILE_KEY);setPersisted(true);}catch{setPersisted(false);}};
  return {profile,persisted,save,clear};
}
