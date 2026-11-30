# تقرير المراجعة التقنية لـ P2

**التاريخ:** 2026-11-30  
**الحالة:** مراجعة فقط؛ لا يعني هذا التقرير اعتماد P2 أو صلاحية ترحيل قاعدة البيانات.

> أُنشئ هذا التقرير بناءً على فحص الملفات الحالية وسجل التنفيذ المتاح. لم يُطبّق Migration، ولم تُحدّث أي Dependency، ولم تُجرَ إصلاحات. تعذّر التحقق من حالة الملفات والـ diff لأن مجلد العمل ليس Git repository. الملف الوحيد الذي أُنشئ في هذه المراجعة هو هذا التقرير.

## 1. الخلاصة التنفيذية

**التوصية: عدم اعتماد تغييرات P2 بعد.** يوجد أساس Domain/Prisma مفيد، لكن لم يُختبر الترحيل على PostgreSQL، واختبار قاعدة البيانات متخطّى، كما أن عدة قواعد معتمدة لا يضمنها التنفيذ الحالي: انتهاء الحجز المؤقت، حدّ قوائم لاعبي المباراة، وقفل القائمة عند بدء المباراة. كذلك لا يمكن إثبات سلامة التغييرات كاملةً دون Git diff، ويُرجّح أن يفشل فحص TypeScript من تثبيت نظيف لأن Prisma Client المولّد مستثنى من Git ولا يظهر أن تثبيته يولّده تلقائيًا أو أن CI يستدعي التوليد.

## 2. Git وحالة الملفات

جرى تنفيذ `git status --short` و`git diff --stat` و`git diff` من `F:\BarrioBall`. فشلت الأوامر برسالة `not a git repository`، كما أن `.git` غير موجود. لذلك لا تتوفر مقارنة موثوقة مع baseline، ولا يمكن الجزم بالقائمة الكاملة للملفات الجديدة/المعدّلة أو بحجم diff. القائمة أدناه مبنية على ملفات P2 الحالية وسجل العمل والطوابع الزمنية، وليست بديلًا عن Git diff.

### ملفات P2 الجديدة أو المنشأة بحسب سجل العمل

| الملف | الغرض |
|---|---|
| [schema.prisma](./apps/api/prisma/schema.prisma) | 12 نموذجًا لـ users/profiles/roles، الفرق والعضويات، الملاعب والصيغ والخانات، الحجوزات، المباريات والجوانب وقوائم اللاعبين. |
| [migration.sql](./apps/api/prisma/migrations/20261130040000_core_domain/migration.sql) و[migration_lock.toml](./apps/api/prisma/migrations/migration_lock.toml) | DDL الأساسي وقيود وفهارس ومشغّلات PostgreSQL الإضافية. |
| [prisma7.config.ts](./apps/api/prisma7.config.ts) | إعداد Prisma 7 وقراءة `DATABASE_URL`. |
| [match-format.ts](./apps/api/src/modules/shared/domain/match-format.ts)، [user.entity.ts](./apps/api/src/modules/identity/domain/user.entity.ts)، [team.entity.ts](./apps/api/src/modules/teams/domain/team.entity.ts)، [field.entity.ts](./apps/api/src/modules/fields/domain/field.entity.ts)، [field-slot.entity.ts](./apps/api/src/modules/fields/domain/field-slot.entity.ts)، [booking.entity.ts](./apps/api/src/modules/bookings/domain/booking.entity.ts)، [booking.repository.ts](./apps/api/src/modules/bookings/domain/booking.repository.ts)، [match.entity.ts](./apps/api/src/modules/matches/domain/match.entity.ts) | كيانات/قواعد Domain وواجهة مستودع الحجز. |
| [prisma-booking.repository.ts](./apps/api/src/modules/bookings/infrastructure/prisma-booking.repository.ts) | محوّل Prisma لتنفيذ واجهة مستودع الحجز. |
| [domain-model.test.mjs](./tests/domain-model.test.mjs)، [database.integration.test.mjs](./tests/database.integration.test.mjs)، [run-database-tests.mjs](./scripts/run-database-tests.mjs) | اختبارات Domain، اختبار PostgreSQL، ومشغّل الاختبارات المقيد بقاعدة ينتهي اسمها بـ `_test`. |

### ملفات P2 المعروفة أنها عُدّلت

- [apps/api/package.json](./apps/api/package.json): Prisma 7.10.1، PostgreSQL adapter/driver، `dotenv` وسكربتات Prisma.
- [apps/api/tsconfig.json](./apps/api/tsconfig.json): `rewriteRelativeImportExtensions`.
- [apps/api/.env.example](./apps/api/.env.example): عنوان اتصال PostgreSQL محلي توضيحي.
- [.gitignore](./.gitignore) و[package-lock.json](./package-lock.json): تجاهل Prisma Client المولّد وتحديث شجرة الاعتماديات.
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)، [TDD.md](./TDD.md)، [README.md](./README.md)، [PROJECT_STATUS.md](./PROJECT_STATUS.md)، [CHANGELOG.md](./CHANGELOG.md): وصف نطاق P2، التشغيل، والتحقق والقيود.
- [package.json](./package.json) في الجذر: لُمِس أثناء تجربة override ثم أزيلت قاعدة الـ override؛ محتواه الحالي لا يحتوي override. لا يمكن تأكيد الـ net diff دون Git.
- سُجّلت تغييرات قرارات P0 السابقة أيضًا في `API_SPECIFICATION.md` و`PROJECT_MASTER.md` و`PRD.md` و`BUSINESS_RULES.md` و`docs/PRODUCT_DECISIONS.md` وملفات الحالة/السجل. لا يمكن فصلها بدقة عن بقية التغييرات دون Git.

المجلد `apps/api/src/generated/prisma` مولّد ومذكور في `.gitignore`، وليس مصدرًا محفوظًا يمكن الاعتماد على وجوده في clone جديد. كما أن مخرجات `dist` متجاهلة.

## 3. Schema والعلاقات والقيود

- المخطط يضم 12 نموذجًا و12 enum. يستخدم UUID للمفاتيح الأساسية، و`Timestamptz(6)` للتواريخ، و`BigInt` للمبالغ بوحدات صغرى، مع `@updatedAt` للحقول المعدّلة.
- علاقات الـ FK الأساسية موجودة، وسياسة الحذف `Restrict` تحفظ السجلات التاريخية. توجد علاقة مركبة تربط الخانة/المباراة بصيغة الملعب، وربط مركب يضمن أن جانب القائمة يتبع المباراة نفسها.
- الفهارس/القيود تشمل uniqueness للبريد والهاتف والـ slug، جانب واحد برقم 1 أو 2، لاعب واحد لكل مباراة، وحجوزات نشطة لكل خانة. كما توجد فهارس جزئية لعضوية اللاعب بالفريق، وقائد واحد ونائب قائد واحد نشطين لكل فريق.
- حقول الحالة معرّفة عبر enums؛ لكن وجود قيم الحالة لا يضمن وحده صحة انتقالاتها. لا توجد آلية عامة لانتقالات الحالة، ولا تحقق من توافق `leftAt` مع حالة العضوية.
- `updated_at` بلا default على مستوى SQL؛ يعتمد إدخاله وتحديثه على Prisma Client. الكتابة الخام إلى هذه الجداول تحتاج تمرير الحقل صراحة.
- لا يفرض المخطط أن يحتوي كل Match على جانبين معًا؛ SQL يحدّ `side_number` بـ 1 أو 2 ويمنع تكرار الرقم، لكنه يسمح بوجود صفر أو جانب واحد. شرط الجانبين موجود في constructor للـ Domain فقط.
- `Match.bookingId` اختياري، ولا يوجد قيد يطابق ملعب/صيغة/موعد المباراة مع الخانة والحجز المرتبطين. يمكن إنشاء سجل Match متصل بحجز غير متوافق في هذه الحقول.
- لا يوجد قيد على مستوى قاعدة البيانات لحدّ اللاعبين حسب الصيغة، أو لقفل القائمة عند بدء المباراة. `rosterLockedAt` حقل فقط، ولا يوجد trigger يمنع تعديل `match_rosters` بعد تعبئته.
- `@@unique([matchId, userId])` يشمل كل الحالات، بما فيها `REMOVED`؛ لذلك لا يمكن إضافة اللاعب نفسه مجددًا إلى سجل المباراة بعد إزالته دون حذف/تعديل السجل. لم يُحسم هذا السلوك في الاختبارات.
- بعض قيود الحذف/التاريخ ليست مستكملة سلوكيًا: لا يوجد قيد يمنع مغادرة القائد قبل نقل القيادة، ولا سجل تدقيق لتغييرات القائمة أو override ما بعد القفل.

## 4. Migration SQL ومطابقته للمخطط

بالمراجعة اليدوية، DDL الأساسي يتوافق ظاهريًا مع النماذج والـ enums والمفاتيح والفهارس الظاهرة في `schema.prisma`. أُضيفت في SQL قيود لا يعبّر عنها Prisma Schema مباشرة، وهذا متوافق مع نهج TDD:

- checks لصحة مدى وقت الخانة، السعر غير السالب، version موجب، اشتراط وجود `hold_expires_at` لحالة `HELD`، ورقم الجانب.
- partial unique indexes للحجز/العضويات النشطة والقائد ونائب القائد.
- triggers لمنع الحجوزات المتداخلة، تعديل خانة محجوزة، وتجاوز خمسة أعضاء نشطين للاعب.

هذه مراجعة ساكنة فقط؛ لم يُشغّل PostgreSQL على الترحيل، ولم يُتحقق من إنشاء الـ triggers أو عملها فعليًا. لا تُعد `prisma validate` أو توليد العميل اختبارًا لصحة SQL المخصص.

### الحجز والتعارض

القيود موجودة في قاعدة البيانات وليست في التطبيق فقط: unique index يمنع حجز الخانة نفسها، ومشغّل يفحص تداخل فترات الخانات باستخدام نطاق نصف مفتوح `[)`، مع قفل صف الخانة وصف الملعب. كما يمنع مشغّل آخر تعديل بيانات الخانة ذات الحجز النشط.

لكن ضمان التزامن غير مثبت: لا يوجد اختبار متزامن لحجزين على خانات مختلفة متداخلة أو للخانة نفسها، ولا اختبار سباق بين الحجز وتعديل الخانة. التصميم يعتمد على trigger وأقفال صفوف بدل قيد exclusion مباشر؛ يجب التحقق من سلوكه تحت مستوى العزل المستخدم قبل اعتباره آمنًا.

يوجد نقص وظيفي واضح في انتهاء الحجوزات المؤقتة: الـ trigger يعتبر `HELD` حجزًا فعالًا بمجرد الحالة، ولا يستبعد hold منتهيًا زمنيًا، ولا توجد مهمة/Use Case تنقله تلقائيًا إلى `EXPIRED`. لذلك يظل hold منتهي الصلاحية حاجزًا للخانة حتى يغيّر كود آخر الحالة. كذلك `NO_SHOW` يظل ضمن حالات الحجز الحاجزة بلا حد زمني في SQL، مع أن القرار المعتمد يقول حتى نهاية الخانة فقط.

## 5. Domain وClean Architecture

- كيانات Domain لا تستورد Prisma أو NestJS أو Infrastructure؛ وواجهة `BookingRepository` في Domain، وتنفيذ Prisma في Infrastructure، واتجاه الاعتماد صحيح.
- `PrismaBookingRepository` ينفّذ `create` فقط، ويستقبل Prisma Client في constructor؛ لا توجد طبقة Application/Use Case للحجز أو إعداد DI يثبت كيفية استخدامه في التطبيق. لذلك هذا محوّل persistence اختُبر مباشرة، وليس تدفق حجز كاملًا.
- حدود Domain الأساسية: تحقق IDs والنصوص، مدى وقت الخانة، السعر/العملة، وجود expiry لحالة `HELD`، وصلاحية جانبي المباراة. هذه قواعد محلية وليست بديلًا عن قيود البيانات المشتركة.
- دالة حدود القائمة لا تُستدعى من repository أو use case، وتتحقق من الحدود العليا فقط. تسمح بعدد لاعبي ميدان أقل من العدد المعتمد للصيغة، ولا تضمن الحد الأدنى/اكتمال القائمة.
- اختبار architecture الحالي يفحص أنماط imports النصية في طبقات domain/application؛ لا يثبت صحة الاعتمادات وقت التشغيل أو وجود Use Cases/DI.

## 6. الاختبارات وما نُفّذ فعليًا

بحسب آخر سجل `npm run ci`: اجتاز التنسيق، فحص الحدود المعمارية، typecheck، وبناء workspaces. أظهر Node test runner **6 ناجحة وواحدة متخطاة**:

- ناجحة: اختبارا حدود المعمارية؛ حدّ العضويات الخمس؛ حدود roster حسب الصيغ؛ الخانات المتجاورة ومدى زمني غير صالح؛ وضرورة expiry لحالة `HELD`.
- متخطّى: اختبار PostgreSQL كامل لأن `TEST_DATABASE_URL` غير مضبوط.
- الاختبار المتخطّى مصمم لفحص إنشاء حجز، تعديل خانة محجوزة، حجز مكرر/متداخل، حد العضويات، وعدم تكرار اللاعب عبر الجانبين؛ لكنه لم ينفّذ فعليًا.
- لم يُختبر: تطبيق migration، SQL checks/triggers، التزامن، انتهاء hold، تحرير no-show عند نهاية الخانة، حدود roster على قاعدة البيانات، roster lock، وجود جانبين كاملين، أو consistency بين الحجز والمباراة.
- `npm run db:test` لم يُنفّذ. كما لم يُشغّل `npm ci` بعد ترقية Prisma 7؛ نجاح `npm ci` المسجل سابقًا يخص أساس P1، لا الحالة الحالية.

### مشكلة التثبيت النظيف وتوليد العميل

يستورد API نوع `PrismaClient` من `src/generated/prisma/client.ts`، والمجلد متجاهل في Git. سكربت root `ci` لا يستدعي `db:generate`، وحزمة `@prisma/client` المثبتة لا تحتوي `postinstall` لتوليد العميل. التوليد موجود ضمن `db:test` فقط، قبل بناء API. بناءً على ذلك، clone نظيف يتبعه `npm ci` ثم `npm run ci` مرشح للفشل في typecheck/build بسبب غياب الملف المولّد. لم يُختبر هذا السيناريو بعد ترقية Prisma 7.

## 7. ترقية Prisma والاعتماديات

- النسخ الحالية: `prisma`, `@prisma/client`, و`@prisma/adapter-pg` على 7.10.1؛ `pg` 8.23.1؛ `dotenv` 18.0.10.
- تتطلب Prisma 7 generator جديدًا بمسار output مخصصًا، `prisma7.config.ts` مع تحميل dotenv، وPostgreSQL adapter. تم تحديث imports والـ test runner لهذه المتطلبات.
- حسب سجل التنفيذ، نُفّذ `npm install`، ثم `npm install --force`، و`npm update effect --force`، و`npm install --package-lock-only --force`، ثم `npm dedupe`. أوامر `--force` و`npm update effect --force` أفادت بأنها up to date ولم تصلح الـ advisory. `npm dedupe` أفاد بإزالة حزمتين وتغيير حزمتين؛ لا يمكن إثبات diff الدقيق في غياب Git.
- ملف lock الحالي يثبت أن `@prisma/config@7.10.1` يطلب `effect@3.20.0` تحديدًا؛ بقيت هذه النسخة بعد تجارب التحديث. لا توجد قاعدة override في `package.json` الحالي.

### `npm audit`

القراءة الحالية أعادت **6 نتائج: 3 عالية، 3 متوسطة، صفر حرجة**:

1. **High — Effect ReDoS**، [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw): `effect@3.20.0`، النطاق المتأثر `<=3.22.0`، عبر `@prisma/config@7.10.1` ثم `prisma@7.10.1`. هذا من toolchain Prisma؛ لم يثبت أنه اعتماد runtime في خدمة API الحالية.
2. **Moderate — minimatch DoS**، [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249): `minimatch@10.2.6`، النطاق المتأثر `>=7.0.0 <11.0.1`، عبر `@expo/fingerprint@0.22.0` وExpo 58.1.0؛ مرتبط بأدوات Expo والبناء.

يقدم `npm audit` إصلاحًا قسريًا بتخفيض Prisma إلى 6.12.0 وExpo إلى 52.0.49، وكلاهما تغيير major وقد يكسر Prisma 7 config/generator/adapter أو توافق تطبيق Expo الحالي. لا يوجد إصلاح آمن مؤكد في النتائج. يمكن دراسة تحديث upstream أو override لإصدارات مصححة فقط بعد اختبار التوافق؛ لا تُعد محاولات `--force` السابقة إصلاحًا.

## 8. مطابقة قواعد العمل وعدم اعتماد افتراضات

### متوافق أو مستبعد عمدًا

- قيم صيغ المباريات وحدودها ومدة 90 دقيقة تتوافق مع القرارات المعتمدة.
- حد خمس عضويات نشطة، قائد ونائب واحدان، عدم تكرار اللاعب في المباراة، ومنع الحجوزات المتداخلة لها مقابلات في المخطط/SQL.
- لا توجد حقول عمر/ولي أمر، ولا جداول دفع أو تحويل أو Jaib، ولا جداول تحديات. هذا متوافق مع حواجز P0 ونطاق P2 المحدود، وليس دليلًا على إلغاء هذه الميزات.
- لم تُضف سياسة دفع أو أهلية قاصرين أو قواعد تسجيل فريق/أفراد على جانب تحدٍ.

### سلوك مفترض أو ناقص يحتاج قرارًا/تصحيحًا

- `YER` قيمة افتراضية لعملة الخانات والحجوزات. لم أعثر في سجل القرارات على قرار مستقل يثبت أن كل أسعار الحجز يجب أن تكون بالريال اليمني؛ يلزم تأكيدها قبل تثبيت القيد.
- defaults مثل `BookingStatus.REQUESTED` و`FieldStatus.PENDING` و`AccountStatus.ACTIVE` خيارات تنفيذية معقولة، لكنها ليست موثقة كقرارات منفصلة.
- معاملة `NO_SHOW` كحجز نشط إلى أجل غير محدد تتجاوز القرار المعتمد «حتى نهاية الخانة»؛ لا يوجد انتقال زمني يوقف الحجز.
- حدود roster المعتمدة ممثلة كحدود عليا في helper فقط، بينما قاعدة عمل «عدد لاعبي الميدان حسب الصيغة» غير مفروضة على التخزين.

## 9. الفروقات مع الوثائق

- **PRD.md / BUSINESS_RULES.md:** انتهاء hold تلقائيًا موصوف كقاعدة، لكن التنفيذ لا ينتهي تلقائيًا ولا يحرر الخانة عند expiry. قفل roster عند بدء المباراة وoverride المدقق موصوفان ومعتمدان، لكن الحقل وحده لا يمنع التعديل ولا يوجد سجل audit. حدود roster ليست مضمونة عند قاعدة البيانات.
- **PRD.md / BUSINESS_RULES.md:** مباراة من جانبين قاعدة معتمدة؛ Domain constructor يفرضها، لكن SQL لا يفرض اكتمال الجانبين.
- **PRD.md / TDD.md / TESTING_STRATEGY.md:** اختبارات التزامن وانتهاء hold من متطلبات الجودة؛ الاختبارات الحالية متسلسلة، واختبار PostgreSQL متخطّى.
- **PRD.md / BUSINESS_RULES.md مقابل DECISIONS.md:** ADR-008 ما زال يصف الدفع النقدي كـ proposed baseline ويقول إن الدفع الإلكتروني معطّل، وADR-009 مشروط بحدوث الدفع؛ بينما وثائق المنتج الأحدث تعتمد Jaib والدفع الإلكتروني ضمن MVP مع إبقاء التنفيذ محجوبًا إلى حين الجاهزية. يلزم توحيد ADRs مع وضع القرار الحالي.
- **DATABASE_SCHEMA.md:** مقدمته تميز النموذج المنطقي المستقبلي عن المنفذ، وهذا يمنع التعارض المباشر؛ لكن الجداول التفصيلية اللاحقة ليست schema الحالي وتضم أمثلة غير موجودة بعد، مثل pricing/schedules/challenges/payment وحقول مختلفة. يجب ألا تُعامل كجرد تنفيذ.
- تحديات الفرق/الأفراد، هوية الأفراد السنوية، المصادقة، الصور/المرافق والجداول الأسبوعية، المدفوعات والإحصاءات غير موجودة في P2. ذلك متسق مع النطاق المحدود، لكنها تبقى فجوات قبل بوابات MVP اللاحقة.

## 10. الملفات التي تحتاج مراجعة

1. `schema.prisma` و`migration.sql` — خصوصًا صلاحية المحفزات تحت التزامن، hold/no-show، roster caps/lock، واتساق Booking/Match.
2. `tests/database.integration.test.mjs` و`run-database-tests.mjs` — تشغيل فعلي على PostgreSQL مخصص، ثم إضافة اختبارات التزامن والحالات الزمنية/الحدود الناقصة.
3. `.gitignore` و`apps/api/package.json` و`package-lock.json` و`package.json` الجذرية و`tsconfig.json` — إثبات `npm ci` نظيف وتوليد Prisma Client قبل typecheck/build.
4. Domain entities و`PrismaBookingRepository` — ربط حدود roster والانتهاء بسير Application حقيقي، مع عدم وضع سياسة غير معتمدة.
5. `DECISIONS.md` و`DATABASE_SCHEMA.md` و`PROJECT_STATUS.md` و`CHANGELOG.md` — توحيد وصف الوضع المنفذ والقرارات.

## 11. قائمة الإصلاحات حسب الأولوية

1. **مانع اعتماد:** توفير Git repository/branch أو baseline صالح ثم مراجعة `git status` و`git diff --stat` و`git diff`؛ لا يمكن اعتماد الملفات دون معرفة كل التغييرات.
2. **مانع اعتماد:** إصلاح/تأكيد مسار Prisma Client المولّد على clone نظيف، ثم اختبار `npm ci` و`npm run ci` من الصفر.
3. **مانع اعتماد:** تشغيل `npm run db:test` على PostgreSQL مخصص ينتهي بـ `_test`، وإثبات نجاح تطبيق migration وإزالة الاختبار من skipped.
4. **أولوية عالية:** اختبار تنافسي للحجوزات المتطابقة والمتداخلة ولسباق الحجز/تعديل الخانة؛ توثيق مستوى العزل وافتراضات القفل.
5. **أولوية عالية:** تنفيذ/تحديد انتقال انتهاء holds، بحيث لا يظل hold منتهيًا حاجزًا للخانة؛ إضافة اختبار انتهاء/إعادة إتاحة.
6. **أولوية عالية:** فرض حدود roster وقفل roster عند بدء المباراة في Use Case مناسب، وتحديد ما يجب حمايته على مستوى DB، مع مسار override/audit معتمد.
7. **أولوية عالية:** حسم اتساق Match مع Booking (الملعب/الصيغة/الموعد) وفرض أن المباراة النهائية لها جانبين بالضبط.
8. **أولوية متوسطة:** حصر `NO_SHOW` حتى `endsAt` وعدم إبقائه حاجزًا بعد ذلك، مع انتقال حالة قابل للاختبار.
9. **أولوية متوسطة:** توحيد ADR-008/009 مع قرار Jaib الحالي، وتأكيد عملة الحجز العامة `YER`.
10. **أولوية متوسطة:** معالجة advisories باستراتيجية غير قسرية واختبارها؛ لا تكرر تخفيضات `--force` دون مراجعة التوافق.

**القرار:** P2 غير جاهزة للاعتماد. لم تُجرَ أي إصلاحات ضمن هذا التدقيق، وسأتوقف هنا انتظارًا لمراجعتك وموافقتك.
