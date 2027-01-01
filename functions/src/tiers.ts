export const TIERS = {
  tutor_free:{name:"Go",price:0,commission:30,storage:500*1024**2,ai:10},
  tutor_plus:{name:"Plus",price:99000,commission:15,storage:10*1024**3,ai:100},
  tutor_pro:{name:"Pro",price:299000,commission:5,storage:-1,ai:-1}
};
export function tier(id:string) {
  return Object.hasOwn(TIERS,id)?TIERS[id as keyof typeof TIERS]:undefined;
}
