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

    // Priority #1: Active Objective / Counter Checkout Magnet (forgiving, zero pixel-hunting!)
    if (preferredTargetId) {
      const pref = byId.get(preferredTargetId);
      if (pref && pref.object.visible) {
        this.getObjectAimPoint(pref.object, this.tmpCenter);
        const dist = this.camPos.distanceTo(this.tmpCenter);
        const isCounterStep =
          pref.kind === 'item' ||
          pref.kind === 'scanner' ||
          pref.kind === 'bag_stand' ||
          pref.kind === 'cash_tray';
        const minDot = isCounterStep ? 0.64 : 0.74;
        if (dist <= pref.range + 0.72) {
          this.toObj.copy(this.tmpCenter).sub(this.camPos).normalize();
          const dot = this.camDir.dot(this.toObj);
          if (dot >= minDot) {
            this.currentTarget = pref;
            return pref;
          }
        }
      }
    }

    // Priority #2: Direct center raycast (preferring physical props/items over NPC body behind counter)
    this.raycaster.setFromCamera(this.center, camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    let directNpcHit: StoreInteractable | null = null;
    for (const hit of hits) {
      const id = hit.object.userData.interactableId as string | undefined;
      if (!id) continue;
      const entry = byId.get(id);
      if (!entry) continue;
      if (hit.distance <= entry.range + 0.22) {
        if (entry.kind === 'npc') {
          if (!directNpcHit) directNpcHit = entry;
          continue;
        }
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
      if (dist > entry.range + 0.25) continue;
      this.toObj.copy(this.tmpCenter).sub(this.camPos).normalize();
      const dot = this.camDir.dot(this.toObj);
      if (dot >= 0.77) {
        const npcPenalty = entry.kind === 'npc' ? 0.24 : 0;
        const score = (dot - 0.77) * 4.2 - dist * 0.08 - npcPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = entry;
        }
      }
    }

    if (best) {
      this.currentTarget = best;
      return best;
    }

    this.currentTarget = directNpcHit;
    return directNpcHit;
  }

  public getTarget(): StoreInteractable | null {
    return this.currentTarget;
  }
}
