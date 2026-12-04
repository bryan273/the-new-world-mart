import * as THREE from 'three';
import { StoreInteractable } from '../world/StoreWorld';

export class InteractionSystem {
  private raycaster = new THREE.Raycaster();
  private center = new THREE.Vector2(0, 0);
  private currentTarget: StoreInteractable | null = null;

  public update(camera: THREE.Camera, interactables: StoreInteractable[]): StoreInteractable | null {
    this.raycaster.setFromCamera(this.center, camera);

    const targets: THREE.Object3D[] = [];
    const byId = new Map<string, StoreInteractable>();
    for (const entry of interactables) {
      if (!entry.object.visible) continue;
      targets.push(entry.object);
      byId.set(entry.id, entry);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      const id = hit.object.userData.interactableId as string | undefined;
      if (!id) continue;
      const entry = byId.get(id);
      if (!entry) continue;
      if (hit.distance <= entry.range) {
        this.currentTarget = entry;
        return entry;
      }
    }

    // Proximity fallback for friendly mobile/iframe usability when looking nearly at object
    const camPos = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    camera.getWorldPosition(camPos);
    camera.getWorldDirection(camDir);

    let best: StoreInteractable | null = null;
    let bestScore = 0.86; // ~30 deg cone
    const objPos = new THREE.Vector3();
    for (const entry of interactables) {
      if (!entry.object.visible) continue;
      entry.object.getWorldPosition(objPos);
      const dist = camPos.distanceTo(objPos);
      if (dist > entry.range * 0.92) continue;
      const dir = objPos.clone().sub(camPos).normalize();
      const dot = camDir.dot(dir);
      if (dot > bestScore) {
        bestScore = dot;
        best = entry;
      }
    }

    this.currentTarget = best;
    return best;
  }

  public getTarget(): StoreInteractable | null {
    return this.currentTarget;
  }
}
