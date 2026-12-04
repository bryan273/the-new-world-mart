import * as THREE from 'three';
import { StoreInteractable } from '../world/StoreWorld';

export class InteractionSystem {
  private raycaster = new THREE.Raycaster();
  private center = new THREE.Vector2(0, 0);
  private currentTarget: StoreInteractable | null = null;
  private tmpBox = new THREE.Box3();
  private tmpCenter = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private camDir = new THREE.Vector3();
  private toObj = new THREE.Vector3();

  private getObjectAimPoint(obj: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    obj.updateMatrixWorld(true);
    this.tmpBox.setFromObject(obj);
    if (!this.tmpBox.isEmpty()) {
      return this.tmpBox.getCenter(out);
    }
    return obj.getWorldPosition(out);
  }

  public update(
    camera: THREE.Camera,
    interactables: StoreInteractable[],
    preferredTargetId: string | null = null
  ): StoreInteractable | null {
    camera.getWorldPosition(this.camPos);
    camera.getWorldDirection(this.camDir);

    const targets: THREE.Object3D[] = [];
    const byId = new Map<string, StoreInteractable>();
    for (const entry of interactables) {
      if (!entry.object.visible) continue;
      targets.push(entry.object);
      byId.set(entry.id, entry);
    }

    // Priority #1: Active Objective Magnet (no pixel-hunting required when near & facing active task!)
    if (preferredTargetId) {
      const pref = byId.get(preferredTargetId);
      if (pref && pref.object.visible) {
        this.getObjectAimPoint(pref.object, this.tmpCenter);
        const dist = this.camPos.distanceTo(this.tmpCenter);
        if (dist <= pref.range + 0.65) {
          this.toObj.copy(this.tmpCenter).sub(this.camPos).normalize();
          const dot = this.camDir.dot(this.toObj);
          if (dot >= 0.76) {
            this.currentTarget = pref;
            return pref;
          }
        }
      }
    }

    // Priority #2: Direct center raycast
    this.raycaster.setFromCamera(this.center, camera);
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

    // Priority #3: Generous view-cone assist using true 3D bounding-box center
    let best: StoreInteractable | null = null;
    let bestScore = -999;
    for (const entry of interactables) {
      if (!entry.object.visible) continue;
      this.getObjectAimPoint(entry.object, this.tmpCenter);
      const dist = this.camPos.distanceTo(this.tmpCenter);
      if (dist > entry.range) continue;
      this.toObj.copy(this.tmpCenter).sub(this.camPos).normalize();
      const dot = this.camDir.dot(this.toObj);
      if (dot >= 0.81) {
        const score = (dot - 0.81) * 4.0 - dist * 0.08;
        if (score > bestScore) {
          bestScore = score;
          best = entry;
        }
      }
    }

    this.currentTarget = best;
    return best;
  }

  public getTarget(): StoreInteractable | null {
    return this.currentTarget;
  }
}
