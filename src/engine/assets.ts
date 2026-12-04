import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

export const CHARACTER_IDS = [
  "nico",
  "abuela_ines",
  "don_teo",
  "paloma",
  "warden_ofelio",
  "marisol",
  "spirit_stout",
  "spirit_dancer",
  "lucho",
  "rosalba",
  "ruperto",
  "chela",
  "severo",
  "pita",
  "celestina",
  "amalia",
  "spirit_brass",
  "spirit_elder",
  "pilar",
  "band_trumpet",
  "band_drum",
  "street_dancer",
  "quica",
] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface CharacterAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

/**
 * Loads the Blender-built character GLBs once and hands out independent clones
 * (skeletons included) for every NPC instance.
 */
export class Assets {
  private loader = new GLTFLoader();
  private chars = new Map<CharacterId, CharacterAsset>();

  async loadCharacters(ids: readonly CharacterId[], onProgress?: (done: number, total: number) => void): Promise<void> {
    let done = 0;
    await Promise.all(
      ids.map(async (id) => {
        if (this.chars.has(id)) return;
        const gltf: GLTF = await this.loader.loadAsync(`${import.meta.env.BASE_URL}assets/characters/${id}.glb`);
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
            m.frustumCulled = false; // skinned bounds don't follow animation
            // Face details (brows, lids, lips) sit a hair above the skin: bias them forward
            if (/^(Brows|Mouth|Lids)$/.test(m.name)) {
              const c = (m.material as THREE.MeshStandardMaterial).clone();
              c.polygonOffset = true;
              c.polygonOffsetFactor = -1;
              c.polygonOffsetUnits = -2;
              m.material = c;
              m.castShadow = false;
            }
            enhanceCharacterMaterial(m.material as THREE.MeshStandardMaterial);
          }
        });
        this.chars.set(id, { scene: gltf.scene, animations: gltf.animations });
        onProgress?.(++done, ids.length);
      }),
    );
  }

  character(id: CharacterId, tint?: (m: THREE.MeshStandardMaterial) => void): CharacterAsset {
    const src = this.chars.get(id);
    if (!src) throw new Error(`Character ${id} not loaded`);
    const scene = SkeletonUtils.clone(src.scene) as THREE.Group;
    if (tint) {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mm) => {
          const c = (mm as THREE.MeshStandardMaterial).clone();
          tint(c);
          return c;
        });
        m.material = Array.isArray(m.material) ? mats : mats[0];
      });
    }
    return { scene, animations: src.animations };
  }
}

/**
 * Feature-animation polish for the figurines: a soft warm rim light so
 * silhouettes separate from dark backgrounds, and eye glow that blooms.
 */
function enhanceCharacterMaterial(m: THREE.MeshStandardMaterial): void {
  if (!m || (m as unknown as { userData: Record<string, unknown> }).userData.enhanced) return;
  m.userData.enhanced = true;
  if (m.name.startsWith("Glow_")) {
    m.emissiveIntensity = 3.5;
    m.toneMapped = true;
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: new THREE.Color(0xffc48a) };
    shader.uniforms.rimStrength = { value: 0.35 };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
        totalEmissiveRadiance += rimColor * pow(rim, 3.0) * rimStrength;`,
      );
  };
  m.customProgramCacheKey = () => "rim";
}
