import {
  DEPTH_MAX_MM,
  DEPTH_MIN_MM,
  MANUAL_CAPACITY_MAX_G,
} from "./constants.js";
import type { FieldIssue, Rig, RigDraft, ValidationResult } from "./types.js";

function issue(field: string, message: string): FieldIssue {
  return { field, message };
}

export function validateRig(rig: Rig | RigDraft, options?: { requirePattern?: boolean }): ValidationResult {
  const errors: FieldIssue[] = [];
  const warnings: FieldIssue[] = [];

  const capacity = rig.float?.capacityG;
  if (capacity === undefined || !Number.isFinite(capacity)) {
    errors.push(issue("float.capacityG", "Float capacity is required."));
  } else if (capacity <= 0) {
    errors.push(issue("float.capacityG", "Float capacity must be greater than 0 g."));
  } else if (rig.float.source === "manual" && capacity > MANUAL_CAPACITY_MAX_G) {
    errors.push(
      issue("float.capacityG", `Manual float capacity must be at most ${MANUAL_CAPACITY_MAX_G} g.`),
    );
  }

  const depth = rig.depthMm;
  if (depth === undefined || !Number.isFinite(depth)) {
    errors.push(issue("depthMm", "Total fishing length is required."));
  } else if (depth < DEPTH_MIN_MM || depth > DEPTH_MAX_MM) {
    errors.push(
      issue("depthMm", `Total fishing length must be from ${DEPTH_MIN_MM} mm to ${DEPTH_MAX_MM} mm.`),
    );
  }

  const swim =
    "swimDepthMm" in rig && rig.swimDepthMm !== undefined ? rig.swimDepthMm : depth;
  if (swim === undefined || !Number.isFinite(swim)) {
    errors.push(issue("swimDepthMm", "Swim depth is required."));
  } else if (swim < DEPTH_MIN_MM || swim > DEPTH_MAX_MM) {
    errors.push(
      issue("swimDepthMm", `Swim depth must be from ${DEPTH_MIN_MM} mm to ${DEPTH_MAX_MM} mm.`),
    );
  } else if (Number.isFinite(depth) && depth > swim + 1e-6) {
    errors.push(
      issue("depthMm", "Total fishing length cannot be deeper than the swim."),
    );
  }

  const hooklength = rig.hooklength?.lengthMm;
  if (hooklength === undefined || !Number.isFinite(hooklength)) {
    errors.push(issue("hooklength.lengthMm", "Hooklength length is required."));
  } else if (hooklength <= 0) {
    errors.push(issue("hooklength.lengthMm", "Hooklength length must be greater than 0."));
  } else if (Number.isFinite(depth) && hooklength >= depth) {
    errors.push(
      issue("hooklength.lengthMm", "Hooklength length must be less than the total fishing length."),
    );
  }

  const mainDiameter = rig.mainline?.diameterMm;
  if (mainDiameter === undefined || !Number.isFinite(mainDiameter) || mainDiameter <= 0) {
    errors.push(issue("mainline.diameterMm", "Mainline diameter must be greater than 0."));
  }

  const hookDiameter = rig.hooklength?.line?.diameterMm;
  if (hookDiameter === undefined || !Number.isFinite(hookDiameter) || hookDiameter <= 0) {
    errors.push(
      issue("hooklength.line.diameterMm", "Hooklength diameter must be greater than 0."),
    );
  } else if (
    mainDiameter !== undefined &&
    Number.isFinite(mainDiameter) &&
    hookDiameter >= mainDiameter
  ) {
    warnings.push(
      issue(
        "hooklength.line.diameterMm",
        "The hooklength is the same diameter as the mainline, or thicker. The rig is still allowed.",
      ),
    );
  }

  const hookSize = rig.hook?.size;
  if (hookSize === undefined || !Number.isFinite(hookSize) || hookSize <= 0) {
    errors.push(issue("hook.size", "Hook size is required."));
  } else if (rig.hook.source === "library" && !rig.hook.pattern) {
    errors.push(issue("hook.pattern", "A library hook needs a pattern."));
  }

  if (options?.requirePattern && !("pattern" in rig && rig.pattern && rig.pattern !== "edited")) {
    const pattern = "pattern" in rig ? rig.pattern : undefined;
    if (!pattern) errors.push(issue("pattern", "A pattern is required to suggest shot."));
  }

  const shot = "shot" in rig ? rig.shot : undefined;
  if (shot && Number.isFinite(depth)) {
    for (const item of shot) {
      if (!(item.positionMm > 0) || item.positionMm > depth) {
        errors.push(
          issue(
            `shot.${item.id}.positionMm`,
            "Shot position must be greater than 0 and no higher than the depth.",
          ),
        );
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function positionOnLine(positionMm: number, depthMm: number): boolean {
  return positionMm > 0 && positionMm <= depthMm;
}
