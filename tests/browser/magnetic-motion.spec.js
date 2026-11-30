import { expect, test } from "@playwright/test";

function reading(page, label) {
  return page
    .getByText(label, { exact: true })
    .locator("xpath=following-sibling::dd[1]");
}

test("静磁场目录展示三个新演示并保留筛选", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "静磁场", exact: true }).click();
  await expect(page.locator(".experiment-card")).toHaveCount(4);
  await page.getByRole("searchbox").fill("感光干板");
  await expect(page.locator(".experiment-card")).toHaveCount(1);
  const card = page.getByRole("link", { name: /轨迹圆动态演示/ });
  await expect
    .poll(() => card.locator("img").evaluate((img) => img.naturalWidth))
    .toBe(600);
  await card.click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "← 实验目录" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("感光干板");
  expect(errors).toEqual([]);
});

test("精确分数比值返回 O，自定义小数比值漂移", async ({ page }) => {
  await page.goto("/experiments/two-region-magnetic-field");
  await page.getByRole("button", { name: "4/3", exact: true }).click();
  await expect(reading(page, "判据 1/(k−1)")).toHaveText("3");
  await page.getByLabel("动画速度").selectOption("4");
  await page.getByRole("button", { name: "开始", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("粒子回到 O 点", {
    timeout: 10000,
  });
  await expect(reading(page, "已走半圆")).toHaveText("左 4 / 右 3");
  await expect(reading(page, "运动时间")).toHaveText("8.00 πr₁/v");
  await expect(reading(page, "当前位置")).toHaveText("(0.00, 0.00) r₁");
  await page.getByRole("slider", { name: "自定义比值" }).fill("1.33");
  await expect(page.getByRole("status")).toContainText("沿 −y 方向漂移");
  await expect(
    page.getByRole("button", { name: "4/3", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("感光干板发射、暂停和扫描命中区间", async ({ page }) => {
  await page.goto("/experiments/particle-in-magnetic-field");
  const angle = page.getByRole("slider", { name: "圆心方位角 θ" });
  await angle.fill("270");
  await expect(reading(page, "能否命中干板")).toHaveText("打不到");
  await angle.fill("90");
  await expect(reading(page, "命中位置（相对 O′）")).toHaveText("+8.0 cm");
  await page.getByLabel("动画速度").selectOption("4");
  await page.getByRole("button", { name: "发射粒子" }).click();
  await expect(reading(page, "累计命中范围")).toHaveText(
    "[+8.0, +8.0] cm，长 0.0 cm",
  );
  await page.getByRole("button", { name: "清除命中点" }).click();
  await expect(reading(page, "累计命中范围")).toHaveText("—");

  await page.getByRole("button", { name: "扫描演示" }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  const pausedAngle = await angle.inputValue();
  await page.waitForTimeout(100);
  await expect(angle).toHaveValue(pausedAngle);
  await page.getByRole("button", { name: "继续", exact: true }).click();
  await expect(reading(page, "累计命中范围")).toHaveText(
    "[-8.0, +12.0] cm，长 20.0 cm",
  );
});

test("回旋加速器视角、普通播放和高圈数引出", async ({ page }) => {
  await page.goto("/experiments/cyclotron");
  await page.getByRole("button", { name: "俯视", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "俯视", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const voltage = page.getByRole("slider", { name: "加速电压 U" });
  const field = page.getByRole("slider", { name: "磁感应强度 B" });
  const radius = page.getByRole("slider", { name: "D 型盒半径 R" });
  await voltage.fill("100");
  await field.fill("0.2");
  await radius.fill("0.3");
  await page.getByLabel("动画速度").selectOption("16");
  await page.getByRole("button", { name: "开始", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "粒子已从 D 型盒边缘引出",
  );
  const finalCount = await reading(page, "已加速次数").textContent();
  const finalTime = await reading(page, "累计回旋时间").textContent();
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await expect(reading(page, "已加速次数")).toHaveText("0");
  await page.getByRole("button", { name: "直达出口" }).click();
  await expect(reading(page, "已加速次数")).toHaveText(finalCount);
  await expect(reading(page, "累计回旋时间")).toHaveText(finalTime);

  await voltage.fill("20");
  await field.fill("1");
  await radius.fill("0.9");
  await page.getByRole("button", { name: "直达出口" }).click();
  await expect(page.getByRole("status")).toContainText(
    "粒子已从 D 型盒边缘引出",
  );
  expect(
    Number(await reading(page, "已加速次数").textContent()),
  ).toBeGreaterThan(900);
  const protonPeriod = await reading(page, "回旋周期 T").textContent();
  await page.getByRole("button", { name: "氘核", exact: true }).click();
  await expect(reading(page, "已加速次数")).toHaveText("0");
  await expect(reading(page, "回旋周期 T")).not.toHaveText(protonPeriod);
  await page.getByText("理想最大速率和动能", { exact: true }).click();
  await expect(page.getByText(/Eₖₘ = q²B²R²/)).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
