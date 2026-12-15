import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError, ErrorCodes } from "@ai-gen-free/core";
import { prisma } from "@ai-gen-free/db";
import { putDefaultGenerationModelsSetting, getDefaultGenerationModelsSetting } from "./service.js";

test("putDefaultGenerationModelsSetting accepts seedream 5.0 pro i2i spicy for spicyI2iModelId and rejects it for normal or t2i slots", async () => {
  const admin = await prisma.user.findFirst({ where: { role: "admin" } });
  assert.ok(admin, "Admin user must exist");
  const actorId = admin.id;

  // Pastikan model seeded dan aktif
  const model = await prisma.modelCatalog.findUnique({
    where: { mode_modelId: { mode: "i2i", modelId: "bytedance/seedream-5.0-pro-i2i-spicy" } },
  });
  assert.ok(model, "Seedream 5.0 Pro I2I Spicy must exist in database");
  assert.equal(model.isSpicy, true);
  assert.equal(model.mode, "i2i");

  const { value: originalConfig } = await getDefaultGenerationModelsSetting();

  try {
    // 1. Sukses jika disetel ke spicyI2iModelId
    const res = await putDefaultGenerationModelsSetting({
      config: {
        spicyI2iModelId: "bytedance/seedream-5.0-pro-i2i-spicy",
      },
      actorId,
      ip: "127.0.0.1",
    });
    assert.equal(res.value.spicyI2iModelId, "bytedance/seedream-5.0-pro-i2i-spicy");

    // 2. Lempar VALIDATION_ERROR jika disetel ke normalI2iModelId (karena model isSpicy === true)
    await assert.rejects(
      async () => {
        await putDefaultGenerationModelsSetting({
          config: {
            normalI2iModelId: "bytedance/seedream-5.0-pro-i2i-spicy",
          },
          actorId,
          ip: "127.0.0.1",
        });
      },
      (err: unknown) => {
        return (
          err instanceof AppError &&
          err.code === ErrorCodes.VALIDATION_ERROR &&
          err.message.includes("tidak valid untuk Normal I2I")
        );
      },
    );

    // 3. Lempar VALIDATION_ERROR jika disetel ke spicyT2iModelId (karena model mode === "i2i", bukan "t2i")
    await assert.rejects(
      async () => {
        await putDefaultGenerationModelsSetting({
          config: {
            spicyT2iModelId: "bytedance/seedream-5.0-pro-i2i-spicy",
          },
          actorId,
          ip: "127.0.0.1",
        });
      },
      (err: unknown) => {
        return (
          err instanceof AppError &&
          err.code === ErrorCodes.VALIDATION_ERROR &&
          err.message.includes("tidak valid untuk Spicy T2I")
        );
      },
    );
  } finally {
    // Kembalikan ke config awal
    await putDefaultGenerationModelsSetting({
      config: originalConfig,
      actorId,
      ip: "127.0.0.1",
    });
  }
});
