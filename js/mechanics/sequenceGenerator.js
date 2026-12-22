/**
 * SPIN CYCLE — Garment & sequence generator.
 *
 * Deterministic for a given seed (mulberry32), so replays, tests and telemetry
 * can reproduce exact garment streams.
 *
 * Rules (Derek v1 §4 "Garment Folding & Sequence System"):
 *  - Each garment gets an N-step directional array; N is drawn from the shift's
 *    inclusive [seqLengthMin, seqLengthMax] (Shift 1: 3–4 … Shift 5: 5–6).
 *  - Anti-fatigue: never more than 2 identical consecutive directions.
 *  - Heavy Fabric (>>): step needs two rapid swipes in its direction (Shift 3+).
 *  - Reverse (Red): the arrow shows one direction, the player must swipe the
 *    opposite (Shift 4+). Anti-fatigue is applied to the REQUIRED swipe
 *    directions, i.e., what the thumb actually has to do.
 *  - Contaminated Garment: no fold sequence; must be rejected (Shift 4+).
 */

import {
  DIRECTIONS,
  createRng,
  opposite,
                 
                   
                   
} from "./shiftConfig.js";

                                                        

                           
                                                             
                   
                                                                      
                      
                         
                                                          
                        
 

                          
             
                    
                        
                    
 

                                   
                
                     
                                                          
                                                
                                       
                       
 

export class SequenceGenerator {
          rng              ;
          nextId = 1;
          shift             ;
          mods                          ;
          forceLength         ;

  constructor(shift             , opts                   = {}) {
    this.shift = shift;
    this.rng = opts.rng ?? createRng(opts.seed ?? 1);
    this.mods = { ...shift.modifiers, ...(opts.modifiers ?? {}) };
    this.forceLength = opts.forceLength;
  }

  setShift(shift             )       {
    this.shift = shift;
    this.mods = { ...shift.modifiers };
  }

          pick   (arr              )    {
    return arr[Math.floor(this.rng() * arr.length)];
  }

          randInt(min        , max        )         {
    return min + Math.floor(this.rng() * (max - min + 1));
  }

  nextGarment()          {
    const id = this.nextId++;
    const contaminated = this.mods.contaminatedChance > 0 && this.rng() < this.mods.contaminatedChance;
    if (contaminated) {
      const rejectType = this.shift.rejectPool.length > 0 ? this.pick(this.shift.rejectPool) : "CONTAMINATED_RAG";
      return { id, type: rejectType, contaminated: true, steps: [] };
    }
    const len = this.forceLength ?? this.randInt(this.shift.seqLengthMin, this.shift.seqLengthMax);
    const steps = this.generateSteps(len);
    let type = this.pick(this.shift.garmentPool);
    if (steps.some((s) => s.modifier === "HEAVY") && this.shift.garmentPool.includes("HEAVY_WORK_PANTS") && this.rng() < 0.6) {
      type = "HEAVY_WORK_PANTS";
    }
    return { id, type, contaminated: false, steps };
  }

  generateSteps(len        )             {
    const steps             = [];
    const requiredSoFar              = [];
    for (let i = 0; i < len; i++) {
      const banned =
        requiredSoFar.length >= 2 && requiredSoFar[i - 1] === requiredSoFar[i - 2] ? requiredSoFar[i - 1] : null;
      const candidates = DIRECTIONS.filter((d) => d !== banned);
      const required = this.pick(candidates);
      requiredSoFar.push(required);

      let modifier               = "NONE";
      const r = this.rng();
      if (this.mods.reverseChance > 0 && r < this.mods.reverseChance) modifier = "REVERSE";
      else if (this.mods.heavyChance > 0 && r < this.mods.reverseChance + this.mods.heavyChance) modifier = "HEAVY";

      steps.push({
        shown: modifier === "REVERSE" ? opposite(required) : required,
        required,
        modifier,
        swipesRequired: modifier === "HEAVY" ? 2 : 1,
      });
    }
    return steps;
  }
}

/** Returns true if no direction repeats more than twice consecutively in the required swipes. */
export function respectsAntiFatigue(steps                     )          {
  for (let i = 2; i < steps.length; i++) {
    if (steps[i].required === steps[i - 1].required && steps[i].required === steps[i - 2].required) return false;
  }
  return true;
}
