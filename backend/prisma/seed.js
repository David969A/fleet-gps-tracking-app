import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const routes = {
  "B-101-FLT": [
    [44.4268, 26.1025],
    [44.4293, 26.1072],
    [44.4331, 26.1117],
    [44.4386, 26.1165],
    [44.4441, 26.1212],
    [44.4501, 26.1265]
  ],
  "B-202-LOG": [
    [44.4654, 26.0856],
    [44.4615, 26.0918],
    [44.4562, 26.0994],
    [44.4497, 26.1081],
    [44.4435, 26.1161],
    [44.4383, 26.1254]
  ],
  "B-303-SRV": [
    [44.4074, 26.1152],
    [44.4138, 26.1141],
    [44.4212, 26.1123],
    [44.4282, 26.1094],
    [44.4363, 26.1071],
    [44.4443, 26.1052]
  ],
  "B-404-VAN": [
    [44.4377, 26.0496],
    [44.4369, 26.0618],
    [44.4356, 26.0761],
    [44.4345, 26.0898],
    [44.4337, 26.1027],
    [44.4318, 26.1174]
  ],
  "B-505-EXP": [
    [44.4754, 26.0692],
    [44.4681, 26.0738],
    [44.4597, 26.0816],
    [44.4527, 26.0901],
    [44.4457, 26.1001],
    [44.4392, 26.1119]
  ]
};

function daysAgo(days, hour = 9) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function daysFromNow(days, hour = 9) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function tripRoute(points, offset = 0) {
  return points.map(([latitude, longitude], index) => ({
    latitude,
    longitude,
    speedKmh: 24 + index * 8 + offset,
    recordedAt: new Date(daysAgo(3, 8).getTime() + index * 7 * 60 * 1000).toISOString()
  }));
}

async function seedSafetyData(organization, vehicleByPlate, drivers) {
  const existingSafetyEvents = await prisma.driverBehaviorEvent.count({
    where: { organizationId: organization.id }
  });

  if (existingSafetyEvents > 0) {
    return;
  }

  const driverByName = Object.fromEntries(drivers.map((driver) => [driver.name, driver]));
  const driverForPlate = {
    "B-101-FLT": driverByName["Mihai Popescu"],
    "B-202-LOG": driverByName["Ioana Marin"],
    "B-303-SRV": driverByName["Andrei Pavel"],
    "B-404-VAN": driverByName["Sorina Dobre"]
  };

  await prisma.alert.createMany({
    data: [
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-101-FLT"].id,
        type: "HARSH_BRAKING",
        severity: "WARNING",
        message: "B-101-FLT has repeated harsh braking events during the morning route.",
        createdAt: daysAgo(1, 9)
      }
    ]
  });

  const behaviorEventDefinitions = [
    ["B-101-FLT", driverForPlate["B-101-FLT"], "HARSH_BRAKING", "MEDIUM", 48, 1, 8],
    ["B-101-FLT", driverForPlate["B-101-FLT"], "HARSH_ACCELERATION", "LOW", 34, 2, 9],
    ["B-101-FLT", driverForPlate["B-101-FLT"], "HARSH_BRAKING", "LOW", 38, 5, 11],
    ["B-202-LOG", driverForPlate["B-202-LOG"], "EXCESSIVE_IDLE", "MEDIUM", 14, 1, 10],
    ["B-202-LOG", driverForPlate["B-202-LOG"], "SPEEDING", "LOW", 99, 4, 16],
    ["B-303-SRV", driverForPlate["B-303-SRV"], "SPEEDING", "HIGH", 122, 3, 12],
    ["B-303-SRV", driverForPlate["B-303-SRV"], "HARSH_CORNERING", "MEDIUM", 105, 6, 13],
    ["B-303-SRV", driverForPlate["B-303-SRV"], "HARSH_ACCELERATION", "MEDIUM", 41, 8, 15],
    ["B-404-VAN", driverForPlate["B-404-VAN"], "SPEEDING", "MEDIUM", 109, 2, 12],
    ["B-404-VAN", driverForPlate["B-404-VAN"], "HARSH_BRAKING", "HIGH", 61, 2, 12],
    ["B-404-VAN", driverForPlate["B-404-VAN"], "HARSH_BRAKING", "MEDIUM", 46, 2, 12],
    ["B-404-VAN", driverForPlate["B-404-VAN"], "EXCESSIVE_IDLE", "LOW", 7, 7, 18],
    ["B-505-EXP", null, "EXCESSIVE_IDLE", "LOW", 9, 4, 14],
    ["B-505-EXP", null, "HARSH_ACCELERATION", "LOW", 35, 9, 10]
  ];

  await prisma.driverBehaviorEvent.createMany({
    data: behaviorEventDefinitions
      .filter(([licensePlate]) => vehicleByPlate[licensePlate])
      .map(([licensePlate, driver, eventType, severity, eventValue, day, hour], index) => {
        const vehicle = vehicleByPlate[licensePlate];
        const route = routes[licensePlate] || routes["B-202-LOG"];
        const [latitude, longitude] = route[index % route.length];

        return {
          organizationId: organization.id,
          driverId: driver?.id || null,
          vehicleId: vehicle.id,
          eventType,
          severity,
          eventValue,
          latitude,
          longitude,
          occurredAt: daysAgo(day, hour)
        };
      })
  });

  await prisma.driverSafetyScoreSnapshot.createMany({
    data: [
      [driverForPlate["B-101-FLT"], 83, 1, 2, 1, 0],
      [driverForPlate["B-202-LOG"], 88, 1, 0, 0, 14],
      [driverForPlate["B-303-SRV"], 76, 1, 0, 1, 0],
      [driverForPlate["B-404-VAN"], 69, 1, 2, 0, 7]
    ]
      .filter(([driver]) => driver)
      .map(([driver, score, speedingCount, harshBrakingCount, harshAccelerationCount, idleMinutes]) => ({
        organizationId: organization.id,
        driverId: driver.id,
        periodStart: daysAgo(30, 0),
        periodEnd: new Date(),
        score,
        speedingCount,
        harshBrakingCount,
        harshAccelerationCount,
        idleMinutes
      }))
  });
}

async function seedDispatchData(organization, vehicleByPlate, drivers) {
  const existingRoutes = await prisma.plannedRoute.count({
    where: { organizationId: organization.id }
  });

  if (existingRoutes > 0) {
    return;
  }

  const driverByName = Object.fromEntries(drivers.map((driver) => [driver.name, driver]));
  const jobDefinitions = [
    ["Central pharmacy delivery", "Regina Elisabeta 21", 44.4311, 26.0977, "HIGH", "IN_PROGRESS", 0, "Farmacia Central"],
    ["Invoice documents pickup", "Calea Victoriei 48", 44.4371, 26.0972, "NORMAL", "IN_PROGRESS", 0, "Fin Consult"],
    ["Restaurant supplies drop", "Strada Polona 15", 44.4501, 26.1049, "NORMAL", "IN_PROGRESS", 0, "Urban Bistro"],
    ["Office equipment delivery", "Bulevardul Dimitrie Pompeiu 9", 44.4791, 26.1025, "URGENT", "IN_PROGRESS", 0, "North Tower"],
    ["North warehouse intake", "Soseaua Bucuresti-Ploiesti 42", 44.4982, 26.0815, "HIGH", "ASSIGNED", 0, "Baneasa Hub"],
    ["Retail replenishment", "Strada Barbu Vacarescu 201", 44.4664, 26.1041, "NORMAL", "ASSIGNED", 0, "Market Point"],
    ["Service call HVAC", "Tineretului 12", 44.4126, 26.1097, "URGENT", "PENDING", 0, "Med Office"],
    ["Printer repair visit", "Splaiul Unirii 160", 44.4166, 26.1336, "NORMAL", "PENDING", 1, "Print House"],
    ["Parcel locker refill", "Piata Romana 5", 44.4468, 26.0978, "LOW", "PENDING", 1, "LockerCo"],
    ["Return pickup", "Militari Residence", 44.4346, 25.9858, "NORMAL", "COMPLETED", 1, "Retail Return"],
    ["Tire partner documents", "Bulevardul Timisoara 56", 44.4252, 26.0339, "LOW", "COMPLETED", 1, "Service Partner"],
    ["Express envelope", "Piata Presei Libere", 44.4782, 26.0712, "HIGH", "COMPLETED", 2, "Press Center"],
    ["Airport spare part", "Otopeni Cargo", 44.5681, 26.0837, "URGENT", "FAILED", 2, "Cargo Desk"],
    ["Client onboarding kit", "Aviatorilor 30", 44.4619, 26.0863, "NORMAL", "CANCELED", 3, "Blue Office"],
    ["South clinic supplies", "Soseaua Oltenitei 105", 44.3898, 26.1224, "HIGH", "PENDING", 0, "South Clinic"],
    ["Courier consolidation", "Unirii 10", 44.4278, 26.1043, "NORMAL", "PENDING", 0, "Central Desk"]
  ];

  const jobs = [];
  for (const [title, address, latitude, longitude, priority, status, dayOffset, customerName] of jobDefinitions) {
    const scheduledDate = ["COMPLETED", "FAILED", "CANCELED"].includes(status)
      ? daysAgo(Math.max(1, dayOffset), 9)
      : daysFromNow(dayOffset, 9);
    const completedAt = status === "COMPLETED" ? new Date(scheduledDate.getTime() + 8 * 60 * 60 * 1000) : null;
    jobs.push(
      await prisma.dispatchJob.create({
        data: {
          organizationId: organization.id,
          title,
          description: "Seeded dispatch task for route planning demonstration.",
          customerName,
          customerPhone: "+40 730 800 900",
          address,
          latitude,
          longitude,
          scheduledDate,
          scheduledTimeStart: new Date(scheduledDate.getTime() + 30 * 60 * 1000),
          scheduledTimeEnd: new Date(scheduledDate.getTime() + 4 * 60 * 60 * 1000),
          priority,
          status,
          completedAt
        }
      })
    );
  }

  const jobByTitle = Object.fromEntries(jobs.map((job) => [job.title, job]));
  const routeDefinitions = [
    {
      title: "Central morning dispatch",
      vehicle: "B-101-FLT",
      driver: "Mihai Popescu",
      status: "ACTIVE",
      plannedDate: daysFromNow(0, 8),
      estimatedDistanceKm: 18.6,
      estimatedDurationMinutes: 88,
      jobs: [
        "Central pharmacy delivery",
        "Invoice documents pickup",
        "Restaurant supplies drop",
        "Office equipment delivery"
      ]
    },
    {
      title: "North retail loop",
      vehicle: "B-202-LOG",
      driver: "Ioana Marin",
      status: "ASSIGNED",
      plannedDate: daysFromNow(0, 10),
      estimatedDistanceKm: 21.4,
      estimatedDurationMinutes: 96,
      jobs: ["North warehouse intake", "Retail replenishment"]
    },
    {
      title: "South service reserve",
      vehicle: "B-303-SRV",
      driver: "Andrei Pavel",
      status: "DRAFT",
      plannedDate: daysFromNow(1, 9),
      estimatedDistanceKm: 14.9,
      estimatedDurationMinutes: 72,
      jobs: ["Service call HVAC", "South clinic supplies"]
    },
    {
      title: "West completed route",
      vehicle: "B-404-VAN",
      driver: "Sorina Dobre",
      status: "COMPLETED",
      plannedDate: daysAgo(1, 9),
      estimatedDistanceKm: 16.2,
      estimatedDurationMinutes: 76,
      actualDistanceKm: 18.9,
      actualDurationMinutes: 94,
      jobs: ["Return pickup", "Tire partner documents"]
    },
    {
      title: "Express completed run",
      vehicle: "B-505-EXP",
      driver: null,
      status: "COMPLETED",
      plannedDate: daysAgo(2, 11),
      estimatedDistanceKm: 11.8,
      estimatedDurationMinutes: 54,
      actualDistanceKm: 12.6,
      actualDurationMinutes: 61,
      jobs: ["Express envelope"]
    }
  ];

  for (const routeDefinition of routeDefinitions) {
    const plannedRoute = await prisma.plannedRoute.create({
      data: {
        organizationId: organization.id,
        title: routeDefinition.title,
        vehicleId: vehicleByPlate[routeDefinition.vehicle].id,
        driverId: routeDefinition.driver ? driverByName[routeDefinition.driver]?.id : null,
        plannedDate: routeDefinition.plannedDate,
        status: routeDefinition.status,
        estimatedDistanceKm: routeDefinition.estimatedDistanceKm,
        estimatedDurationMinutes: routeDefinition.estimatedDurationMinutes,
        actualDistanceKm: routeDefinition.actualDistanceKm,
        actualDurationMinutes: routeDefinition.actualDurationMinutes
      }
    });

    await prisma.plannedRouteStop.createMany({
      data: routeDefinition.jobs.map((jobTitle, index) => {
        const job = jobByTitle[jobTitle];
        const expected = new Date(routeDefinition.plannedDate.getTime() + (index + 1) * 24 * 60 * 1000);
        const completed = routeDefinition.status === "COMPLETED";

        return {
          plannedRouteId: plannedRoute.id,
          dispatchJobId: job.id,
          stopOrder: index + 1,
          latitude: job.latitude,
          longitude: job.longitude,
          address: job.address,
          expectedArrivalTime: expected,
          actualArrivalTime: completed ? new Date(expected.getTime() + (6 + index * 3) * 60 * 1000) : null,
          status: completed ? "COMPLETED" : "PENDING"
        };
      })
    });
  }
}

async function seedUtilizationData(organization, vehicleByPlate, drivers) {
  const existingUtilizationTrip = await prisma.trip.findFirst({
    where: {
      organizationId: organization.id,
      startLabel: "Utilization demo: Central morning load"
    }
  });

  if (existingUtilizationTrip) {
    return;
  }

  const driverByVehicleId = Object.fromEntries(
    drivers
      .filter((driver) => driver.assignedVehicleId)
      .map((driver) => [driver.assignedVehicleId, driver])
  );

  const utilizationTrips = [
    ["B-101-FLT", "Utilization demo: Central morning load", "North commercial route", 1, 6, 210, 92.4, 48, 16],
    ["B-101-FLT", "Utilization demo: Retail replenishment", "East retail loop", 2, 10, 188, 78.7, 46, 12],
    ["B-101-FLT", "Utilization demo: Same-day delivery loop", "Pipera return", 3, 7, 164, 66.2, 44, 10],
    ["B-404-VAN", "Utilization demo: West parcel wave", "Central depot", 1, 11, 150, 61.5, 43, 24],
    ["B-404-VAN", "Utilization demo: Afternoon parcel wave", "Militari partner", 4, 13, 142, 56.9, 42, 21],
    ["B-202-LOG", "Utilization demo: Waiting-heavy Baneasa loop", "University handoff", 2, 8, 96, 25.8, 34, 36],
    ["B-505-EXP", "Utilization demo: Short document transfer", "Central office", 5, 9, 34, 8.6, 31, 5]
  ];

  for (const [index, definition] of utilizationTrips.entries()) {
    const [licensePlate, startLabel, endLabel, day, hour, durationMinutes, distanceKm, averageSpeedKmh, idleMinutes] =
      definition;
    const vehicle = vehicleByPlate[licensePlate];

    if (!vehicle) {
      continue;
    }

    const rawPoints = routes[licensePlate] || routes["B-202-LOG"];
    const startedAt = daysAgo(day, hour);
    const endedAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
    const driver = driverByVehicleId[vehicle.id];

    await prisma.trip.create({
      data: {
        organizationId: organization.id,
        vehicleId: vehicle.id,
        driverId: driver?.id,
        startLabel,
        endLabel,
        startLatitude: rawPoints[0][0],
        startLongitude: rawPoints[0][1],
        endLatitude: rawPoints[rawPoints.length - 1][0],
        endLongitude: rawPoints[rawPoints.length - 1][1],
        startedAt,
        endedAt,
        durationMinutes,
        distanceKm,
        averageSpeedKmh,
        maximumSpeedKmh: averageSpeedKmh + 24,
        idleMinutes,
        estimatedFuelCost: Number((distanceKm * vehicle.averageConsumptionL100km * 0.078).toFixed(2)),
        routePoints: tripRoute(rawPoints, index + 10)
      }
    });
  }
}

async function seedFinancialData(organization, vehicleByPlate) {
  const trips = await prisma.trip.findMany({
    where: { organizationId: organization.id }
  });

  for (const trip of trips) {
    if (trip.estimatedRevenue === null || trip.estimatedRevenue === undefined) {
      const estimatedRevenue = Number((trip.distanceKm * 18 + trip.durationMinutes * 2.5 + 120).toFixed(2));
      const actualRevenue = Number((estimatedRevenue * (0.94 + (trip.distanceKm % 7) / 100)).toFixed(2));
      await prisma.trip.update({
        where: { id: trip.id },
        data: { estimatedRevenue, actualRevenue }
      });
    }
  }

  const plannedRoutes = await prisma.plannedRoute.findMany({
    where: { organizationId: organization.id },
    include: { stops: true }
  });

  for (const route of plannedRoutes) {
    if (route.estimatedRevenue === null || route.estimatedRevenue === undefined) {
      const estimatedRevenue = Number((route.estimatedDistanceKm * 22 + route.stops.length * 145).toFixed(2));
      await prisma.plannedRoute.update({
        where: { id: route.id },
        data: {
          estimatedRevenue,
          actualRevenue: route.status === "COMPLETED" ? Number((estimatedRevenue * 0.97).toFixed(2)) : null
        }
      });
    }
  }

  const existingExpenses = await prisma.expense.count({
    where: {
      organizationId: organization.id,
      description: { contains: "financial demo", mode: "insensitive" }
    }
  });

  if (existingExpenses > 0) {
    return;
  }

  const expenseRows = [
    ["B-101-FLT", "INSURANCE", 780, 3, "Monthly insurance allocation - financial demo"],
    ["B-101-FLT", "LEASING", 2450, 4, "Leasing cost allocation - financial demo"],
    ["B-101-FLT", "TOLL", 165, 2, "Urban toll and access charges - financial demo"],
    ["B-202-LOG", "INSURANCE", 840, 5, "Monthly insurance allocation - financial demo"],
    ["B-202-LOG", "LEASING", 2650, 6, "Leasing cost allocation - financial demo"],
    ["B-202-LOG", "PARKING", 310, 8, "Customer-zone parking fees - financial demo"],
    ["B-303-SRV", "TAX", 420, 7, "Document and road tax allocation - financial demo"],
    ["B-303-SRV", "OTHER", 260, 9, "Field equipment storage cost - financial demo"],
    ["B-404-VAN", "INSURANCE", 920, 2, "Monthly insurance allocation - financial demo"],
    ["B-404-VAN", "LEASING", 3180, 3, "High monthly ownership cost - financial demo"],
    ["B-404-VAN", "PARKING", 390, 1, "Depot parking allocation - financial demo"],
    ["B-505-EXP", "INSURANCE", 520, 8, "Monthly insurance allocation - financial demo"],
    ["B-505-EXP", "TOLL", 80, 10, "Express-route tolls - financial demo"],
    ["B-606-TRK", "INSURANCE", 1350, 11, "Heavy vehicle insurance - financial demo"],
    ["B-606-TRK", "TAX", 980, 13, "Truck road tax allocation - financial demo"],
    ["B-707-RNT", "LEASING", 1550, 12, "Reserve rental ownership cost - financial demo"],
    ["B-707-RNT", "OTHER", 450, 6, "Storage and documents while inactive - financial demo"],
    [null, "OTHER", 700, 15, "Fleet software subscriptions - financial demo"],
    [null, "PARKING", 620, 18, "Shared depot parking - financial demo"]
  ];

  await prisma.expense.createMany({
    data: expenseRows.map(([licensePlate, category, amount, day, description]) => ({
      organizationId: organization.id,
      vehicleId: licensePlate ? vehicleByPlate[licensePlate]?.id : null,
      category,
      amount,
      expenseDate: daysAgo(day, 14),
      description
    }))
  });
}

function documentStatusFor(expirationDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expirationDate);
  expiry.setHours(0, 0, 0, 0);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / 86400000);

  if (days < 0) return "EXPIRED";
  if (days <= 30) return "EXPIRING_SOON";
  return "ACTIVE";
}

async function seedVehicleDocumentsData(organization, vehicleByPlate) {
  const existingDocuments = await prisma.vehicleDocument.count({
    where: { organizationId: organization.id }
  });

  if (existingDocuments > 0) {
    return;
  }

  const documentRows = [
    ["B-101-FLT", "INSURANCE", "RCA insurance policy", "RCA-B101-2026", daysAgo(250), daysFromNow(74), "Annual insurance policy."],
    ["B-101-FLT", "TECHNICAL_INSPECTION", "Technical inspection", "ITP-B101", daysAgo(330), daysFromNow(18), "Inspection renewal appointment should be scheduled."],
    ["B-202-LOG", "INSURANCE", "Cargo van insurance", "RCA-B202-2026", daysAgo(310), daysFromNow(12), "Expiring soon for logistics route coverage."],
    ["B-202-LOG", "ROAD_TAX", "Road tax certificate", "TAX-B202", daysAgo(360), daysAgo(4), "Expired road tax must be renewed before dispatch."],
    ["B-303-SRV", "REGISTRATION", "Registration certificate", "REG-B303", daysAgo(650), daysFromNow(220), "Valid registration document."],
    ["B-303-SRV", "WARRANTY", "Manufacturer warranty", "WAR-B303", daysAgo(430), daysFromNow(24), "Warranty ends soon; review service coverage."],
    ["B-404-VAN", "TECHNICAL_INSPECTION", "Technical inspection", "ITP-B404", daysAgo(390), daysAgo(12), "Vehicle requires inspection before high-load routes."],
    ["B-404-VAN", "LEASING_CONTRACT", "Leasing agreement", "LEASE-B404", daysAgo(540), daysFromNow(95), "Monthly leasing contract."],
    ["B-505-EXP", "INSURANCE", "Hybrid car insurance", "RCA-B505", daysAgo(180), daysFromNow(155), "Active express vehicle insurance."],
    ["B-606-TRK", "ROAD_TAX", "Heavy vehicle road tax", "TAX-B606", daysAgo(360), daysFromNow(9), "Heavy vehicle road tax expires soon."],
    ["B-606-TRK", "REGISTRATION", "Truck registration", "REG-B606", daysAgo(900), daysFromNow(365), "Valid truck registration."],
    ["B-707-RNT", "INSURANCE", "Reserve vehicle insurance", "RCA-B707", daysAgo(370), daysAgo(30), "Expired while vehicle is in reserve maintenance."],
    ["B-707-RNT", "OTHER", "Rental operating authorization", "AUTH-B707", daysAgo(120), daysFromNow(42), "Operating authorization for rental reserve vehicle."]
  ];

  const createdDocuments = [];

  for (const [licensePlate, documentType, title, documentNumber, issueDate, expirationDate, notes] of documentRows) {
    const vehicle = vehicleByPlate[licensePlate];

    if (!vehicle) {
      continue;
    }

    createdDocuments.push(
      await prisma.vehicleDocument.create({
        data: {
          organizationId: organization.id,
          vehicleId: vehicle.id,
          documentType,
          title,
          documentNumber,
          issueDate,
          expirationDate,
          notes,
          status: documentStatusFor(expirationDate)
        },
        include: { vehicle: true }
      })
    );
  }

  const alertRows = createdDocuments
    .filter((document) => ["EXPIRING_SOON", "EXPIRED"].includes(document.status))
    .map((document) => ({
      organizationId: organization.id,
      vehicleId: document.vehicleId,
      type: document.status === "EXPIRED" ? "DOCUMENT_EXPIRED" : "DOCUMENT_EXPIRING",
      severity: document.status === "EXPIRED" ? "CRITICAL" : "WARNING",
      message:
        document.status === "EXPIRED"
          ? `${document.documentType.replaceAll("_", " ")} for ${document.vehicle.licensePlate} is expired.`
          : `${document.documentType.replaceAll("_", " ")} for ${document.vehicle.licensePlate} expires soon.`,
      createdAt: daysAgo(0, 8)
    }));

  if (alertRows.length) {
    await prisma.alert.createMany({ data: alertRows });
  }
}

async function seed() {
  const existingDemo = await prisma.user.findUnique({
    where: { email: "admin@fleetdemo.com" }
  });

  if (existingDemo) {
    const organization = await prisma.organization.findUnique({
      where: { id: existingDemo.organizationId },
      include: { vehicles: true, drivers: true }
    });

    if (organization) {
      await seedSafetyData(
        organization,
        Object.fromEntries(organization.vehicles.map((vehicle) => [vehicle.licensePlate, vehicle])),
        organization.drivers
      );
      await seedDispatchData(
        organization,
        Object.fromEntries(organization.vehicles.map((vehicle) => [vehicle.licensePlate, vehicle])),
        organization.drivers
      );
      await seedUtilizationData(
        organization,
        Object.fromEntries(organization.vehicles.map((vehicle) => [vehicle.licensePlate, vehicle])),
        organization.drivers
      );
      await seedFinancialData(
        organization,
        Object.fromEntries(organization.vehicles.map((vehicle) => [vehicle.licensePlate, vehicle]))
      );
      await seedVehicleDocumentsData(
        organization,
        Object.fromEntries(organization.vehicles.map((vehicle) => [vehicle.licensePlate, vehicle]))
      );
    }

    console.log("Demo fleet data already exists.");
    return;
  }

  const passwordHash = await bcrypt.hash("Admin123!", 12);
  const organization = await prisma.organization.create({
    data: {
      name: "Bucharest Fleet Demo",
      settings: { create: { gpsRetentionDays: 90 } },
      users: {
        create: [
          {
            name: "Elena Ionescu",
            email: "admin@fleetdemo.com",
            passwordHash,
            role: "ADMIN"
          },
          {
            name: "Radu Dispatcher",
            email: "manager@fleetdemo.com",
            passwordHash,
            role: "MANAGER"
          },
          {
            name: "Ana Viewer",
            email: "viewer@fleetdemo.com",
            passwordHash,
            role: "VIEWER"
          }
        ]
      }
    }
  });

  const vehicleDefinitions = [
    {
      name: "Central Delivery 01",
      licensePlate: "B-101-FLT",
      brand: "Ford",
      model: "Transit",
      year: 2022,
      vehicleType: "VAN",
      fuelType: "DIESEL",
      averageConsumptionL100km: 9.4,
      status: "MOVING",
      currentOdometerKm: 61742,
      fuelLevelPercent: 68
    },
    {
      name: "North Logistics 02",
      licensePlate: "B-202-LOG",
      brand: "Mercedes-Benz",
      model: "Sprinter",
      year: 2021,
      vehicleType: "VAN",
      fuelType: "DIESEL",
      averageConsumptionL100km: 10.2,
      status: "IDLE",
      currentOdometerKm: 84220,
      fuelLevelPercent: 46
    },
    {
      name: "Field Service 03",
      licensePlate: "B-303-SRV",
      brand: "Dacia",
      model: "Duster",
      year: 2023,
      vehicleType: "SERVICE",
      fuelType: "PETROL",
      averageConsumptionL100km: 7.3,
      status: "MOVING",
      currentOdometerKm: 32440,
      fuelLevelPercent: 31
    },
    {
      name: "West Parcel 04",
      licensePlate: "B-404-VAN",
      brand: "Renault",
      model: "Master",
      year: 2020,
      vehicleType: "VAN",
      fuelType: "DIESEL",
      averageConsumptionL100km: 10.8,
      status: "MOVING",
      currentOdometerKm: 96570,
      fuelLevelPercent: 17
    },
    {
      name: "Express Car 05",
      licensePlate: "B-505-EXP",
      brand: "Toyota",
      model: "Corolla",
      year: 2024,
      vehicleType: "CAR",
      fuelType: "HYBRID",
      averageConsumptionL100km: 5.2,
      status: "IDLE",
      currentOdometerKm: 18840,
      fuelLevelPercent: 77
    },
    {
      name: "Long Haul 06",
      licensePlate: "B-606-TRK",
      brand: "Iveco",
      model: "Eurocargo",
      year: 2019,
      vehicleType: "TRUCK",
      fuelType: "DIESEL",
      averageConsumptionL100km: 18.6,
      status: "OFFLINE",
      currentOdometerKm: 144905,
      fuelLevelPercent: 54
    },
    {
      name: "Rental Reserve 07",
      licensePlate: "B-707-RNT",
      brand: "Volkswagen",
      model: "Caddy",
      year: 2022,
      vehicleType: "RENTAL",
      fuelType: "DIESEL",
      averageConsumptionL100km: 6.8,
      status: "MAINTENANCE",
      currentOdometerKm: 49212,
      fuelLevelPercent: 42
    }
  ];

  const vehicles = [];

  for (const definition of vehicleDefinitions) {
    const seededRoute = routes[definition.licensePlate];
    const lastPoint = seededRoute?.[seededRoute.length - 1];
    vehicles.push(
      await prisma.vehicle.create({
        data: {
          organizationId: organization.id,
          ...definition,
          currentLatitude: lastPoint?.[0],
          currentLongitude: lastPoint?.[1],
          currentSpeedKmh: definition.status === "MOVING" ? 44 : 0,
          currentHeading: 72,
          lastPingAt: seededRoute ? new Date() : daysAgo(1, 14),
          vin: `VF-DEMO-${definition.licensePlate.replaceAll("-", "")}`
        }
      })
    );
  }

  const vehicleByPlate = Object.fromEntries(vehicles.map((vehicle) => [vehicle.licensePlate, vehicle]));
  const drivers = await Promise.all([
    prisma.driver.create({
      data: {
        organizationId: organization.id,
        name: "Mihai Popescu",
        phone: "+40 721 100 101",
        email: "mihai.popescu@fleetdemo.com",
        licenseNumber: "RO-B-553912",
        assignedVehicleId: vehicleByPlate["B-101-FLT"].id,
        notes: "Morning delivery corridor."
      }
    }),
    prisma.driver.create({
      data: {
        organizationId: organization.id,
        name: "Ioana Marin",
        phone: "+40 722 200 202",
        email: "ioana.marin@fleetdemo.com",
        licenseNumber: "RO-B-222401",
        assignedVehicleId: vehicleByPlate["B-202-LOG"].id
      }
    }),
    prisma.driver.create({
      data: {
        organizationId: organization.id,
        name: "Andrei Pavel",
        phone: "+40 723 300 303",
        email: "andrei.pavel@fleetdemo.com",
        licenseNumber: "RO-IF-843121",
        assignedVehicleId: vehicleByPlate["B-303-SRV"].id
      }
    }),
    prisma.driver.create({
      data: {
        organizationId: organization.id,
        name: "Sorina Dobre",
        phone: "+40 724 400 404",
        licenseNumber: "RO-B-130023",
        assignedVehicleId: vehicleByPlate["B-404-VAN"].id
      }
    }),
    prisma.driver.create({
      data: {
        organizationId: organization.id,
        name: "Victor Stan",
        phone: "+40 725 500 505",
        email: "victor.stan@fleetdemo.com",
        licenseNumber: "RO-B-772901",
        active: false,
        notes: "Seasonal support driver."
      }
    })
  ]);

  const devices = [];

  for (const vehicle of vehicles) {
    devices.push(
      await prisma.trackerDevice.create({
        data: {
          organizationId: organization.id,
          vehicleId: vehicle.id,
          label: `${vehicle.name} tracker`,
          deviceCode: `DEMO-${vehicle.licensePlate}`,
          deviceToken: `demo-token-${vehicle.licensePlate.toLowerCase()}`,
          status: routes[vehicle.licensePlate] ? "ONLINE" : "OFFLINE",
          lastSeenAt: routes[vehicle.licensePlate] ? new Date() : daysAgo(1, 14)
        }
      })
    );
  }

  const deviceByVehicleId = Object.fromEntries(devices.map((device) => [device.vehicleId, device]));

  await prisma.geofence.createMany({
    data: [
      {
        organizationId: organization.id,
        name: "Central Depot",
        centerLatitude: 44.4268,
        centerLongitude: 26.1025,
        radiusMeters: 700,
        description: "Loading and dispatch area near the city center."
      },
      {
        organizationId: organization.id,
        name: "North Delivery Zone",
        centerLatitude: 44.4654,
        centerLongitude: 26.0856,
        radiusMeters: 950,
        description: "High-volume customer corridor."
      },
      {
        organizationId: organization.id,
        name: "Service Partner",
        centerLatitude: 44.4377,
        centerLongitude: 26.0496,
        radiusMeters: 500,
        description: "Maintenance partner and tire storage."
      }
    ]
  });

  for (const [licensePlate, points] of Object.entries(routes)) {
    const vehicle = vehicleByPlate[licensePlate];
    const device = deviceByVehicleId[vehicle.id];
    await prisma.locationPing.createMany({
      data: points.map(([latitude, longitude], index) => ({
        organizationId: organization.id,
        vehicleId: vehicle.id,
        trackerDeviceId: device.id,
        latitude,
        longitude,
        speedKmh: index === 0 ? 0 : 24 + index * 7,
        heading: 65 + index * 6,
        odometerKm: vehicle.currentOdometerKm - (points.length - index) * 1.2,
        fuelLevelPercent: vehicle.fuelLevelPercent - index * 0.4,
        recordedAt: new Date(Date.now() - (points.length - index) * 8 * 60 * 1000)
      }))
    });
  }

  const tripDefinitions = [
    ["B-101-FLT", drivers[0], "Central Depot", "Pipera offices", 42, 18.4, 53],
    ["B-202-LOG", drivers[1], "Baneasa hub", "University corridor", 51, 23.7, 47],
    ["B-303-SRV", drivers[2], "Tineretului", "Victoriei service call", 37, 14.1, 41],
    ["B-404-VAN", drivers[3], "West stockroom", "Central Depot", 45, 20.6, 50],
    ["B-505-EXP", null, "North client", "Central invoice drop", 31, 12.2, 39],
    ["B-101-FLT", drivers[0], "Central Depot", "Retail loop", 64, 31.8, 57],
    ["B-606-TRK", null, "Regional intake", "Bucharest warehouse", 98, 71.3, 44]
  ];

  for (const [index, definition] of tripDefinitions.entries()) {
    const [licensePlate, driver, startLabel, endLabel, durationMinutes, distanceKm, averageSpeedKmh] =
      definition;
    const vehicle = vehicleByPlate[licensePlate];
    const rawPoints = routes[licensePlate] || routes["B-202-LOG"];
    const startedAt = daysAgo(index + 1, 7 + (index % 3));
    const endedAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
    await prisma.trip.create({
      data: {
        organizationId: organization.id,
        vehicleId: vehicle.id,
        driverId: driver?.id,
        startLabel,
        endLabel,
        startLatitude: rawPoints[0][0],
        startLongitude: rawPoints[0][1],
        endLatitude: rawPoints[rawPoints.length - 1][0],
        endLongitude: rawPoints[rawPoints.length - 1][1],
        startedAt,
        endedAt,
        durationMinutes,
        distanceKm,
        averageSpeedKmh,
        maximumSpeedKmh: averageSpeedKmh + 31,
        idleMinutes: 4 + index,
        estimatedFuelCost: Number((distanceKm * vehicle.averageConsumptionL100km * 0.078).toFixed(2)),
        routePoints: tripRoute(rawPoints, index)
      }
    });
  }

  await prisma.fuelEntry.createMany({
    data: [
      ["B-101-FLT", 2, 51.2, 7.33, 61710],
      ["B-101-FLT", 12, 47.8, 7.28, 61310],
      ["B-202-LOG", 4, 63.1, 7.34, 84165],
      ["B-303-SRV", 6, 38.4, 7.12, 32387],
      ["B-404-VAN", 3, 70.2, 7.36, 96520],
      ["B-505-EXP", 8, 33.6, 7.1, 18760],
      ["B-606-TRK", 16, 118.4, 7.41, 144700]
    ].map(([licensePlate, day, liters, pricePerLiter, odometerKm]) => ({
      organizationId: organization.id,
      vehicleId: vehicleByPlate[licensePlate].id,
      entryDate: daysAgo(day, 18),
      liters,
      pricePerLiter,
      totalCost: Number((liters * pricePerLiter).toFixed(2)),
      odometerKm,
      notes: "Demo fuel receipt entered by dispatch."
    }))
  });

  await prisma.maintenanceRecord.createMany({
    data: [
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-101-FLT"].id,
        title: "Oil and filter service",
        description: "Preventive service after high delivery mileage.",
        dueDate: daysAgo(10),
        completed: true,
        completedAt: daysAgo(9),
        dueOdometerKm: 61500,
        cost: 860,
        provider: "AutoCare Militari"
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-202-LOG"].id,
        title: "Brake inspection",
        dueDate: daysFromNow(6),
        dueOdometerKm: 84500,
        cost: 320,
        provider: "Fleet Service North"
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-404-VAN"].id,
        title: "Tire replacement",
        dueDate: daysAgo(18),
        completed: true,
        completedAt: daysAgo(17),
        cost: 2350,
        provider: "Service Partner"
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-707-RNT"].id,
        title: "Technical inspection and insurance renewal",
        dueDate: daysFromNow(2),
        dueOdometerKm: 49300,
        cost: 540,
        notes: "Vehicle remains unavailable until documents are approved."
      }
    ]
  });

  await prisma.alert.createMany({
    data: [
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-404-VAN"].id,
        type: "LOW_FUEL",
        severity: "WARNING",
        message: "B-404-VAN fuel level is approaching dispatch threshold.",
        createdAt: daysAgo(0, 8)
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-606-TRK"].id,
        type: "DEVICE_OFFLINE",
        severity: "WARNING",
        message: "B-606-TRK tracker has not reported since yesterday.",
        createdAt: daysAgo(1, 15)
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-101-FLT"].id,
        type: "GEOFENCE_EXIT",
        severity: "INFO",
        message: "B-101-FLT left Central Depot.",
        createdAt: daysAgo(0, 7)
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-202-LOG"].id,
        type: "MAINTENANCE_DUE",
        severity: "WARNING",
        message: "Brake inspection is due soon for B-202-LOG.",
        createdAt: daysAgo(2, 10)
      },
      {
        organizationId: organization.id,
        vehicleId: vehicleByPlate["B-303-SRV"].id,
        type: "SPEED_LIMIT",
        severity: "CRITICAL",
        message: "B-303-SRV exceeded the configured demo speed threshold.",
        acknowledged: true,
        createdAt: daysAgo(3, 12)
      }
    ]
  });

  await seedSafetyData(organization, vehicleByPlate, drivers);
  await seedDispatchData(organization, vehicleByPlate, drivers);
  await seedUtilizationData(organization, vehicleByPlate, drivers);
  await seedFinancialData(organization, vehicleByPlate);
  await seedVehicleDocumentsData(organization, vehicleByPlate);

  console.log("Seeded FleetPulse demo organization.");
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
