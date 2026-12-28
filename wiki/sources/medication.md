# Medication tracking requirements

On 2026-12-27 the owner requested [habit tracking and fixed prescription courses](../../raw/medication.md), then requested implementation of the proposed plan. See [Medications](../concepts/medication.md) for derived rules and examples.

Design references: HL7 FHIR distinguishes [orders](https://hl7.org/fhir/R5/medicationrequest.html) from [reported use](https://hl7.org/fhir/R5/medicationstatement.html). [Apple Health](https://support.apple.com/en-us/105064) supports logging medicines, vitamins and supplements as taken or skipped. Neither source defines OpenHealth's adherence calculation.
