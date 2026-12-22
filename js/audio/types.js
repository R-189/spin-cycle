/**
 * SPIN CYCLE — Audio / haptics shared types.
 *
 * The engine contracts with Marcus's mechanics are imported with `import type`
 * only, so there is exactly one definition of GameEvent / ThreatEvent /
 * HapticPattern / DeathCause and zero drift is enforced by the compiler. The
 * import is erased at runtime, so the audio package has no runtime dependency
 * on the mechanics package.
 */

             
            
             
                
            
               
                                           
                                                                                                                

                                                                                                                                  

// ---------------------------------------------------------------------------
// Minimal Web Audio host interfaces (browser + headless Node mock)
// ---------------------------------------------------------------------------

                                 
                
                                                            
                                                                   
                                                                        
                                                                                    
                                                    
 

                                
                                                                                                 
                     
 

                                                 
                                
 

                                                                         

                                                       
                       
                                     
                                  
                             
                            
 

                                                                                                                          

                                                   
                   
                                     
                             
                                
 

                                  
                          
                              
                                    
                                                
 

                                                         
                                 
                
                                        
                                                                 
                            
 

                                                         
                               
 

                                                               
                                     
                                
                                 
                                  
                                   
 

/** Subset of the real AudioContext state, plus WebKit's non-standard "interrupted". */
                                                                                       

                                   
                               
                              
                                                 
                                      
                         
                                     
                                   
                                                                                              
                                         
                                                      
                                          
                          
                            
 

// ---------------------------------------------------------------------------
// Generic event-target host (DOM elements, window, document) — structural
// ---------------------------------------------------------------------------

                                                 

                                  
                                                                                  
                                                                                     
 

// ---------------------------------------------------------------------------
// Mixer
// ---------------------------------------------------------------------------

/** User-facing mixer channels. "sfx" drives the core bus + UI bus together. */
                                                                

                              
                 
              
              
                  
 

                                
                 
                      
 

/** Persistence hook (e.g. localStorage wrapper) for mute + mixer levels. */
                                
                                        
                                      
 

// ---------------------------------------------------------------------------
// Visual Audio Cues (GDD §7.3) — shape + position coded, never color
// ---------------------------------------------------------------------------

                                                                
                                                                               
                                                                           
                           
                     
                      
                       
                      
                  
                   
                    

                                 
                           
                      
                          
                        
                      
                                                                                  
                 
                     
                                                     
            
 

export const VISUAL_CUE_MAP                                                                                    = {
  CRAWLER: { edge: "left", shape: "SCRATCH_LINES" },
  WATCHER: { edge: "top", shape: "RING" },
  LAMP: { edge: "right", shape: "BOLT" },
  CONTAMINATION: { edge: "bottom", shape: "DROPLET" },
  // v1.4 Lint Widow: right of centre (renderer offsets it inward from the lamp's BOLT using `offset`).
  WIDOW: { edge: "right", shape: "TENDRIL", offset: 0.4 },
};

// ---------------------------------------------------------------------------
// Frequency bands
// ---------------------------------------------------------------------------

                                                                             

                            
             
                    
                
                
                 
                                                                                          
                      
 

// ---------------------------------------------------------------------------
// Haptics host interfaces
// ---------------------------------------------------------------------------

                                
                                               
 

/** AHAP-compatible event descriptor (Apple Haptic and Audio Pattern). */
                                     
                                                                                                                
                                   
 

                            
               
                                                    
                         
                                        
 

                                     
                                                                   
               
                                                                          
 

                              
             
                                                                             
 

/**
 * Native iOS bridge (WKScriptMessageHandler → CHHapticEngine). Implemented by
 * the native shell; `playPattern` receives AHAP JSON-compatible descriptors.
 */
                                    
                         
                                                      
                                                                    
                                                                            
                                   
                   
 

                            
                                                  
                                      
 
