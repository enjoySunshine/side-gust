import { describe, it, expect } from "vitest";

import { Vec2 } from "../common/Vec2";
import { World } from "../dynamics/World";
import { Body } from "../dynamics/Body";
import { BoxShape } from "../collision/shape/BoxShape";
import { Serializer } from "../serializer";

const WIND_SPEED = 3;
const HALF_WIDTH = 0.15;
const HALF_HEIGHT = 0.4;

// standing, lying, heavy (standing), already at wind speed (standing)
const BOX_DEFS = [
  { x: 0, angle: 0, density: 1, vx: 0 },
  { x: 5, angle: Math.PI / 2, density: 1, vx: 0 },
  { x: 10, angle: 0, density: 4, vx: 0 },
  { x: 15, angle: 0, density: 1, vx: WIND_SPEED },
];

const MASSES = ["0.2400000000000000", "0.2400000000000000", "0.9600000000000000", "0.2400000000000000"];

function createWindWorld(): { world: World; bodies: Body[] } {
  const world = new World({
    gravity: Vec2.zero(),
    windSpeed: WIND_SPEED,
  });
  const bodies = BOX_DEFS.map((def) => {
    const body = world.createBody({
      type: "dynamic",
      position: new Vec2(def.x, 0),
      angle: def.angle,
      linearVelocity: new Vec2(def.vx, 0),
    });
    body.createFixture(new BoxShape(HALF_WIDTH, HALF_HEIGHT), {
      density: def.density,
      friction: 0,
    });
    return body;
  });
  return { world, bodies };
}

function p16(value: number): string {
  return value.toPrecision(16);
}

function listBodies(world: World): Body[] {
  const list: Body[] = [];
  for (let body = world.getBodyList(); body; body = body.getNext()) {
    list.push(body);
  }
  return list;
}

function expectState(bodies: Body[], expected: Array<[x: string, vx: string]>): void {
  bodies.forEach((body, i) => {
    expect(p16(body.getPosition().x), `body ${i} x`).toBe(expected[i][0]);
    expect(p16(body.getPosition().y), `body ${i} y`).toBe("0.000000000000000");
    expect(p16(body.getLinearVelocity().x), `body ${i} vx`).toBe(expected[i][1]);
    expect(p16(body.getLinearVelocity().y), `body ${i} vy`).toBe("0.000000000000000");
  });
  expect(bodies[0].getAngle()).toBe(0);
  expect(bodies[1].getAngle()).toBe(Math.PI / 2);
  expect(bodies[2].getAngle()).toBe(0);
  expect(bodies[3].getAngle()).toBe(0);
}

describe("Wind", function (): void {
  it("pushes boxes toward the wind speed, 60 steps per second", function (): void {
    const { world, bodies } = createWindWorld();

    const timeStep = 1 / 60;

    world.step(timeStep);
    expectState(bodies, [
      ["0.004166666666666667", "0.2500000000000000"],
      ["5.001562500000000", "0.09375000000000001"],
      ["10.00104166666667", "0.06250000000000000"],
      ["15.05000000000000", "3.000000000000000"],
    ]);

    for (let i = 1; i < 30; ++i) {
      world.step(timeStep);
    }
    expectState(bodies, [
      ["0.9904301974963805", "2.779471650019742"],
      ["5.547975187416887", "1.842628669515708"],
      ["10.39958694439462", "1.404782624177080"],
      ["16.50000000000002", "3.000000000000000"],
    ]);

    for (let i = 30; i < 60; ++i) {
      world.step(timeStep);
    }
    expectState(bodies, [
      ["2.452972001581084", "2.983789082284995"],
      ["6.680693112752427", "2.553497201124340"],
      ["11.31445426876659", "2.151760507957546"],
      ["18.00000000000004", "3.000000000000000"],
    ]);
  });

  it("pushes boxes toward the wind speed, 30 steps per second", function (): void {
    const { world, bodies } = createWindWorld();

    const timeStep = 1 / 30;

    world.step(timeStep);
    expectState(bodies, [
      ["0.01666666666666667", "0.5000000000000000"],
      ["5.006250000000000", "0.1875000000000000"],
      ["10.00416666666667", "0.1250000000000000"],
      ["15.10000000000000", "3.000000000000000"],
    ]);

    for (let i = 1; i < 30; ++i) {
      world.step(timeStep);
    }
    expectState(bodies, [
      ["2.502106360116544", "2.987361839300738"],
      ["6.716386195416743", "2.567227609166506"],
      ["11.34154284419912", "2.163204985827232"],
      ["18.00000000000002", "3.000000000000000"],
    ]);
  });

  it("keeps the wind and the boxes when saved and reopened half way", function (): void {
    const { world, bodies } = createWindWorld();

    const timeStep = 1 / 60;
    for (let i = 0; i < 30; ++i) {
      world.step(timeStep);
    }

    // write the wind and the four boxes into a manifest, then open it again
    const json = Serializer.toJson(world);
    const reopened = Serializer.fromJson(JSON.parse(JSON.stringify(json)));

    expect(reopened.getWindSpeed()).toBe(WIND_SPEED);

    // the reopened world lists its bodies in the same order as the saved one
    const order = listBodies(world).map((body) => bodies.indexOf(body));
    const reopenedList = listBodies(reopened);
    expect(reopenedList.length).toBe(4);

    const reopenedBodies: Body[] = [];
    reopenedList.forEach((body, i) => {
      reopenedBodies[order[i]] = body;
    });

    // masses are kept, and the boxes carry no extra notes
    reopenedBodies.forEach((body, i) => {
      expect(p16(body.getMass()), `body ${i} mass`).toBe(MASSES[i]);
      expect(body.getUserData(), `body ${i} userData`).toBeNull();
    });

    // the reopened world continues exactly like the original one
    for (let i = 30; i < 60; ++i) {
      reopened.step(timeStep);
    }
    expectState(reopenedBodies, [
      ["2.452972001581084", "2.983789082284995"],
      ["6.680693112752427", "2.553497201124340"],
      ["11.31445426876659", "2.151760507957546"],
      ["18.00000000000004", "3.000000000000000"],
    ]);

    // sanity check on the original bodies, too
    bodies.forEach((body, i) => {
      expect(p16(body.getMass()), `body ${i} mass`).toBe(MASSES[i]);
      expect(body.getUserData(), `body ${i} userData`).toBeNull();
    });
  });
});
