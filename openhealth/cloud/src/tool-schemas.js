// Generated from the local OpenHealth MCP tools/list. personId is resolved from auth.
export const toolSchemas = [
  {
    "name": "weight.log",
    "description": "Log current body weight in kilograms. Returns id, kg and loggedAtMs (Unix milliseconds).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kg": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "requestId": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "kg"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "weight.adjust",
    "description": "Correct a measurement by id. Supply the replacement kg, not a delta.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "id": {
          "type": "integer",
          "minimum": 1
        },
        "kg": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "requestId": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "id",
        "kg"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "weight.getLatest",
    "description": "Get the newest corrected measurement, or null if none exists.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    }
  },
  {
    "name": "weight.list",
    "description": "List up to 100 measurements newest first. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "cursor": {
          "type": "integer",
          "minimum": 1
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "lab.log",
    "description": "Record one reviewed report atomically. Use RFC 3339 timestamps. Identical retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "report"
      ],
      "properties": {
        "report": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "laboratory",
            "externalId",
            "collectedAt",
            "observations"
          ],
          "properties": {
            "laboratory": {
              "type": "string"
            },
            "externalId": {
              "type": "string",
              "description": "Stable lab report identifier; unique per laboratory and person."
            },
            "collectedAt": {
              "type": "string",
              "format": "date-time"
            },
            "validatedAt": {
              "type": "string",
              "format": "date-time"
            },
            "documentRef": {
              "type": "string"
            },
            "notes": {
              "type": "string"
            },
            "observations": {
              "type": "array",
              "minItems": 1,
              "maxItems": 500,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "id",
                  "source",
                  "value"
                ],
                "properties": {
                  "id": {
                    "type": "string",
                    "description": "Stable row identifier within this report."
                  },
                  "biomarker": {
                    "type": "string",
                    "description": "Stable specimen- and method-specific key. Omit for unmapped tests."
                  },
                  "specimen": {
                    "type": "string"
                  },
                  "method": {
                    "type": "string"
                  },
                  "loinc": {
                    "type": "string"
                  },
                  "origin": {
                    "enum": [
                      "reported",
                      "calculated",
                      "measured",
                      "unknown"
                    ]
                  },
                  "interpretation": {
                    "enum": [
                      "low",
                      "high",
                      "normal",
                      "abnormal",
                      "critical"
                    ],
                    "description": "Only the flag printed by the laboratory."
                  },
                  "notes": {
                    "type": "string"
                  },
                  "source": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "label",
                      "value"
                    ],
                    "properties": {
                      "label": {
                        "type": "string"
                      },
                      "value": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      },
                      "page": {
                        "type": "integer",
                        "minimum": 1
                      },
                      "section": {
                        "type": "string"
                      }
                    }
                  },
                  "value": {
                    "oneOf": [
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "quantity"
                          },
                          "amount": {
                            "type": "string",
                            "description": "Exact signed decimal using a dot, no exponent."
                          },
                          "unit": {
                            "type": "string"
                          },
                          "comparator": {
                            "enum": [
                              "=",
                              "<",
                              "<=",
                              ">",
                              ">="
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "code"
                        ],
                        "properties": {
                          "type": {
                            "const": "coded"
                          },
                          "code": {
                            "type": "string"
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "text"
                        ],
                        "properties": {
                          "type": {
                            "const": "text"
                          },
                          "text": {
                            "type": "string"
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "reason"
                        ],
                        "properties": {
                          "type": {
                            "const": "absent"
                          },
                          "reason": {
                            "type": "string"
                          }
                        }
                      }
                    ]
                  },
                  "referenceRanges": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "kind"
                      ],
                      "properties": {
                        "kind": {
                          "enum": [
                            "reference",
                            "therapeutic",
                            "interpretation"
                          ]
                        },
                        "low": {
                          "type": "string"
                        },
                        "high": {
                          "type": "string"
                        },
                        "lowInclusive": {
                          "type": "boolean"
                        },
                        "highInclusive": {
                          "type": "boolean"
                        },
                        "label": {
                          "type": "string"
                        },
                        "sourceText": {
                          "type": "string"
                        }
                      }
                    }
                  },
                  "links": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "kind",
                        "target"
                      ],
                      "properties": {
                        "kind": {
                          "enum": [
                            "derived_from",
                            "equivalent_representation",
                            "component_of"
                          ]
                        },
                        "target": {
                          "type": "string"
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "lab.get",
    "description": "Read an active report and its current revision.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reportId"
      ],
      "properties": {
        "reportId": {
          "type": "string"
        }
      }
    }
  },
  {
    "name": "lab.adjust",
    "description": "Replace a complete observation by its existing id. Use the current report revision and give a reason.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reportId",
        "revision",
        "reason",
        "observation"
      ],
      "properties": {
        "reportId": {
          "type": "string"
        },
        "revision": {
          "type": "integer",
          "minimum": 1
        },
        "reason": {
          "type": "string"
        },
        "observation": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "source",
            "value"
          ],
          "properties": {
            "id": {
              "type": "string",
              "description": "Stable row identifier within this report."
            },
            "biomarker": {
              "type": "string",
              "description": "Stable specimen- and method-specific key. Omit for unmapped tests."
            },
            "specimen": {
              "type": "string"
            },
            "method": {
              "type": "string"
            },
            "loinc": {
              "type": "string"
            },
            "origin": {
              "enum": [
                "reported",
                "calculated",
                "measured",
                "unknown"
              ]
            },
            "interpretation": {
              "enum": [
                "low",
                "high",
                "normal",
                "abnormal",
                "critical"
              ],
              "description": "Only the flag printed by the laboratory."
            },
            "notes": {
              "type": "string"
            },
            "source": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "label",
                "value"
              ],
              "properties": {
                "label": {
                  "type": "string"
                },
                "value": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                },
                "page": {
                  "type": "integer",
                  "minimum": 1
                },
                "section": {
                  "type": "string"
                }
              }
            },
            "value": {
              "oneOf": [
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "amount"
                  ],
                  "properties": {
                    "type": {
                      "const": "quantity"
                    },
                    "amount": {
                      "type": "string",
                      "description": "Exact signed decimal using a dot, no exponent."
                    },
                    "unit": {
                      "type": "string"
                    },
                    "comparator": {
                      "enum": [
                        "=",
                        "<",
                        "<=",
                        ">",
                        ">="
                      ]
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "code"
                  ],
                  "properties": {
                    "type": {
                      "const": "coded"
                    },
                    "code": {
                      "type": "string"
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "text"
                  ],
                  "properties": {
                    "type": {
                      "const": "text"
                    },
                    "text": {
                      "type": "string"
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "reason"
                  ],
                  "properties": {
                    "type": {
                      "const": "absent"
                    },
                    "reason": {
                      "type": "string"
                    }
                  }
                }
              ]
            },
            "referenceRanges": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "kind"
                ],
                "properties": {
                  "kind": {
                    "enum": [
                      "reference",
                      "therapeutic",
                      "interpretation"
                    ]
                  },
                  "low": {
                    "type": "string"
                  },
                  "high": {
                    "type": "string"
                  },
                  "lowInclusive": {
                    "type": "boolean"
                  },
                  "highInclusive": {
                    "type": "boolean"
                  },
                  "label": {
                    "type": "string"
                  },
                  "sourceText": {
                    "type": "string"
                  }
                }
              }
            },
            "links": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "kind",
                  "target"
                ],
                "properties": {
                  "kind": {
                    "enum": [
                      "derived_from",
                      "equivalent_representation",
                      "component_of"
                    ]
                  },
                  "target": {
                    "type": "string"
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "lab.retract",
    "description": "Remove a report from active views, preserving its event history. Requires the current revision.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reportId",
        "revision",
        "reason"
      ],
      "properties": {
        "reportId": {
          "type": "string"
        },
        "revision": {
          "type": "integer",
          "minimum": 1
        },
        "reason": {
          "type": "string"
        }
      }
    }
  },
  {
    "name": "lab.list",
    "description": "List active report summaries newest collection first. Pass nextCursor as cursor.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  },
  {
    "name": "lab.history",
    "description": "Find all observations for an exact biomarker key, grouped by report, newest first.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "biomarker"
      ],
      "properties": {
        "biomarker": {
          "type": "string"
        },
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  },
  {
    "name": "lab.getLatest",
    "description": "Get the newest report entry for a biomarker including all matching rows, or null.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "biomarker"
      ],
      "properties": {
        "biomarker": {
          "type": "string"
        }
      }
    }
  },
  {
    "name": "lab.flagged",
    "description": "List observations explicitly flagged by the laboratory, grouped by report.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  },
  {
    "name": "lab.search",
    "description": "Find stored observations by label, biomarker key or LOINC substring, grouped by report.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "query"
      ],
      "properties": {
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        },
        "query": {
          "type": "string"
        }
      }
    }
  },
  {
    "name": "lab.biomarkers",
    "description": "List recorded biomarkers with latest and previous comparable values, changes, flags, favorites, sparkline points and measurement counts. Pass nextCursor as cursor.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  },
  {
    "name": "lab.trend",
    "description": "List all measurements for an exact biomarker key across active reports, newest first, with a biomarker summary. Pass nextCursor as cursor.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "biomarker"
      ],
      "properties": {
        "biomarker": {
          "type": "string",
          "minLength": 1
        },
        "cursor": {
          "type": "string"
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  },
  {
    "name": "ingredient.create",
    "description": "Create a reusable ingredient with nutrients per 100 g, provenance, optional portions and density. Identical requestId retries replay the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "ingredient"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "ingredient": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "nutrition",
            "source"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Ingredient name."
            },
            "nutrition": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kcal",
                "protein",
                "carbs",
                "fat"
              ],
              "properties": {
                "kcal": {
                  "description": "Energy in kilocalories per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "protein": {
                  "description": "Protein in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "carbs": {
                  "description": "Carbohydrate in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "fat": {
                  "description": "Fat in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "fiber": {
                  "description": "Optional dietary fiber in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "sugar": {
                  "description": "Optional sugar in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "saturatedFat": {
                  "description": "Optional saturated fat in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "salt": {
                  "description": "Optional salt in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                }
              }
            },
            "source": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "type"
              ],
              "properties": {
                "type": {
                  "enum": [
                    "llm_estimate",
                    "product_label",
                    "food_database",
                    "user_provided"
                  ],
                  "description": "Provenance of the nutrition data: llm_estimate, product_label, food_database, or user_provided."
                },
                "note": {
                  "type": "string",
                  "description": "Optional provenance note such as a product or label reference."
                }
              }
            },
            "brand": {
              "type": "string",
              "description": "Optional brand name."
            },
            "aliases": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "Optional alternate names or search aliases."
            },
            "portions": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "id",
                  "name",
                  "grams"
                ],
                "properties": {
                  "id": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Portion id, unique within the ingredient."
                  },
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Human-readable portion name such as slice or cup."
                  },
                  "grams": {
                    "description": "Edible grams in one portion.",
                    "oneOf": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "string"
                      }
                    ]
                  },
                  "estimated": {
                    "type": "boolean",
                    "description": "Whether grams is estimated rather than measured."
                  }
                }
              },
              "description": "Optional household portions with gram weights."
            },
            "densityGPerMl": {
              "description": "Optional density in grams per milliliter for volume-to-mass conversion.",
              "oneOf": [
                {
                  "type": "number"
                },
                {
                  "type": "string"
                }
              ]
            },
            "densityEstimated": {
              "type": "boolean",
              "description": "Whether density is estimated rather than measured."
            }
          }
        }
      }
    }
  },
  {
    "name": "ingredient.update",
    "description": "Replace a complete ingredient using the current revision. Give a new requestId for each distinct write.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision",
        "ingredient"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        },
        "ingredient": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "nutrition",
            "source"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Ingredient name."
            },
            "nutrition": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kcal",
                "protein",
                "carbs",
                "fat"
              ],
              "properties": {
                "kcal": {
                  "description": "Energy in kilocalories per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "protein": {
                  "description": "Protein in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "carbs": {
                  "description": "Carbohydrate in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "fat": {
                  "description": "Fat in grams per 100 g of edible ingredient.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "fiber": {
                  "description": "Optional dietary fiber in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "sugar": {
                  "description": "Optional sugar in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "saturatedFat": {
                  "description": "Optional saturated fat in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "salt": {
                  "description": "Optional salt in grams per 100 g.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                }
              }
            },
            "source": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "type"
              ],
              "properties": {
                "type": {
                  "enum": [
                    "llm_estimate",
                    "product_label",
                    "food_database",
                    "user_provided"
                  ],
                  "description": "Provenance of the nutrition data: llm_estimate, product_label, food_database, or user_provided."
                },
                "note": {
                  "type": "string",
                  "description": "Optional provenance note such as a product or label reference."
                }
              }
            },
            "brand": {
              "type": "string",
              "description": "Optional brand name."
            },
            "aliases": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "Optional alternate names or search aliases."
            },
            "portions": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "id",
                  "name",
                  "grams"
                ],
                "properties": {
                  "id": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Portion id, unique within the ingredient."
                  },
                  "name": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Human-readable portion name such as slice or cup."
                  },
                  "grams": {
                    "description": "Edible grams in one portion.",
                    "oneOf": [
                      {
                        "type": "number"
                      },
                      {
                        "type": "string"
                      }
                    ]
                  },
                  "estimated": {
                    "type": "boolean",
                    "description": "Whether grams is estimated rather than measured."
                  }
                }
              },
              "description": "Optional household portions with gram weights."
            },
            "densityGPerMl": {
              "description": "Optional density in grams per milliliter for volume-to-mass conversion.",
              "oneOf": [
                {
                  "type": "number"
                },
                {
                  "type": "string"
                }
              ]
            },
            "densityEstimated": {
              "type": "boolean",
              "description": "Whether density is estimated rather than measured."
            }
          }
        }
      }
    }
  },
  {
    "name": "ingredient.get",
    "description": "Read an ingredient and its current revision, or a specific revision when provided.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Optional specific revision to read; omit for the current revision."
        }
      }
    }
  },
  {
    "name": "ingredient.search",
    "description": "Search ingredients by name, aliases or brand. The query may be empty to match all. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "query"
      ],
      "properties": {
        "query": {
          "type": "string",
          "description": "Search text. May be empty to list all records."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "description": "Maximum number of items per page (1-100)."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        }
      }
    }
  },
  {
    "name": "ingredient.archive",
    "description": "Archive an ingredient using its current revision, preserving history. Requires a replay requestId.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        }
      }
    }
  },
  {
    "name": "recipe.create",
    "description": "Create a reusable recipe from ingredient components and a yield. Quantities for ingredients use grams, kilograms, milliliters, liters or declared portions. Identical requestId retries replay the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "recipe"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "recipe": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "ingredients",
            "yield"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Recipe name."
            },
            "ingredients": {
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "ingredientId",
                  "quantity"
                ],
                "properties": {
                  "ingredientId": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Ingredient id referenced by this recipe component."
                  },
                  "revision": {
                    "type": "integer",
                    "minimum": 1,
                    "description": "Optional ingredient revision; omit for the current revision."
                  },
                  "quantity": {
                    "oneOf": [
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "grams"
                          },
                          "amount": {
                            "description": "Amount in grams.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "kilograms"
                          },
                          "amount": {
                            "description": "Amount in kilograms.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "milliliters"
                          },
                          "amount": {
                            "description": "Volume in milliliters.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "liters"
                          },
                          "amount": {
                            "description": "Volume in liters.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "portionId",
                          "count"
                        ],
                        "properties": {
                          "type": {
                            "const": "portion"
                          },
                          "portionId": {
                            "type": "string",
                            "minLength": 1,
                            "description": "Id of a portion declared on the ingredient."
                          },
                          "count": {
                            "description": "Number of portions.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              },
              "description": "Ingredient components in the recipe."
            },
            "yield": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "grams": {
                  "description": "Optional total edible yield in grams.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "portions": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "id",
                      "name",
                      "count"
                    ],
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Serving id, unique within the recipe yield."
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Human-readable serving name such as bowl or slice."
                      },
                      "count": {
                        "description": "Number of servings represented by this yield portion.",
                        "oneOf": [
                          {
                            "type": "number"
                          },
                          {
                            "type": "string"
                          }
                        ]
                      }
                    }
                  },
                  "description": "Optional named serving portions produced by the recipe."
                },
                "estimated": {
                  "type": "boolean",
                  "description": "Whether the yield is estimated rather than measured."
                }
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "recipe.update",
    "description": "Replace a complete recipe using the current revision. Give a new requestId for each distinct write.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision",
        "recipe"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        },
        "recipe": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "ingredients",
            "yield"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Recipe name."
            },
            "ingredients": {
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "ingredientId",
                  "quantity"
                ],
                "properties": {
                  "ingredientId": {
                    "type": "string",
                    "minLength": 1,
                    "description": "Ingredient id referenced by this recipe component."
                  },
                  "revision": {
                    "type": "integer",
                    "minimum": 1,
                    "description": "Optional ingredient revision; omit for the current revision."
                  },
                  "quantity": {
                    "oneOf": [
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "grams"
                          },
                          "amount": {
                            "description": "Amount in grams.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "kilograms"
                          },
                          "amount": {
                            "description": "Amount in kilograms.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "milliliters"
                          },
                          "amount": {
                            "description": "Volume in milliliters.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "amount"
                        ],
                        "properties": {
                          "type": {
                            "const": "liters"
                          },
                          "amount": {
                            "description": "Volume in liters.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      },
                      {
                        "type": "object",
                        "additionalProperties": false,
                        "required": [
                          "type",
                          "portionId",
                          "count"
                        ],
                        "properties": {
                          "type": {
                            "const": "portion"
                          },
                          "portionId": {
                            "type": "string",
                            "minLength": 1,
                            "description": "Id of a portion declared on the ingredient."
                          },
                          "count": {
                            "description": "Number of portions.",
                            "oneOf": [
                              {
                                "type": "number"
                              },
                              {
                                "type": "string"
                              }
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              },
              "description": "Ingredient components in the recipe."
            },
            "yield": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "grams": {
                  "description": "Optional total edible yield in grams.",
                  "oneOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string"
                    }
                  ]
                },
                "portions": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "id",
                      "name",
                      "count"
                    ],
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Serving id, unique within the recipe yield."
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Human-readable serving name such as bowl or slice."
                      },
                      "count": {
                        "description": "Number of servings represented by this yield portion.",
                        "oneOf": [
                          {
                            "type": "number"
                          },
                          {
                            "type": "string"
                          }
                        ]
                      }
                    }
                  },
                  "description": "Optional named serving portions produced by the recipe."
                },
                "estimated": {
                  "type": "boolean",
                  "description": "Whether the yield is estimated rather than measured."
                }
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "recipe.get",
    "description": "Read a recipe and its current revision, or a specific revision when provided.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Optional specific revision to read; omit for the current revision."
        }
      }
    }
  },
  {
    "name": "recipe.search",
    "description": "Search recipes by name. The query may be empty to match all. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "query"
      ],
      "properties": {
        "query": {
          "type": "string",
          "description": "Search text. May be empty to list all records."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "description": "Maximum number of items per page (1-100)."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        }
      }
    }
  },
  {
    "name": "recipe.archive",
    "description": "Archive a recipe using its current revision, preserving history. Requires a replay requestId.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        }
      }
    }
  },
  {
    "name": "meal.log",
    "description": "Record one meal atomically. Use RFC 3339 eatenAt with an offset, tagged ingredients or recipes, and requestId as the replay key. Identical retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "meal"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "meal": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "eatenAt",
            "items"
          ],
          "properties": {
            "type": {
              "enum": [
                "breakfast",
                "lunch",
                "dinner",
                "snack"
              ],
              "description": "Meal type: breakfast, lunch, dinner, or snack."
            },
            "eatenAt": {
              "type": "string",
              "format": "date-time",
              "description": "When the meal was eaten as an RFC 3339 timestamp with an offset."
            },
            "items": {
              "type": "array",
              "minItems": 1,
              "items": {
                "oneOf": [
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "ingredientId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "ingredient"
                      },
                      "ingredientId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Ingredient id consumed directly."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional ingredient revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "milliliters"
                              },
                              "amount": {
                                "description": "Volume in milliliters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "liters"
                              },
                              "amount": {
                                "description": "Volume in liters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a portion declared on the ingredient."
                              },
                              "count": {
                                "description": "Number of portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          }
                        ]
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "recipeId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "recipe"
                      },
                      "recipeId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Recipe id consumed as part of the meal."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional recipe revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a serving declared in the recipe yield."
                              },
                              "count": {
                                "description": "Number of yield portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "fraction"
                            ],
                            "properties": {
                              "type": {
                                "const": "batch"
                              },
                              "fraction": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Fraction of the recipe batch, such as 1/2 or 0.5."
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                ]
              },
              "description": "Ingredients and recipes consumed in this meal."
            }
          }
        }
      }
    }
  },
  {
    "name": "meal.preview",
    "description": "Calculate meal lines and nutrient totals without saving the meal. Use the same meal input shape as meal.log.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "meal"
      ],
      "properties": {
        "meal": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "eatenAt",
            "items"
          ],
          "properties": {
            "type": {
              "enum": [
                "breakfast",
                "lunch",
                "dinner",
                "snack"
              ],
              "description": "Meal type: breakfast, lunch, dinner, or snack."
            },
            "eatenAt": {
              "type": "string",
              "format": "date-time",
              "description": "When the meal was eaten as an RFC 3339 timestamp with an offset."
            },
            "items": {
              "type": "array",
              "minItems": 1,
              "items": {
                "oneOf": [
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "ingredientId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "ingredient"
                      },
                      "ingredientId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Ingredient id consumed directly."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional ingredient revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "milliliters"
                              },
                              "amount": {
                                "description": "Volume in milliliters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "liters"
                              },
                              "amount": {
                                "description": "Volume in liters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a portion declared on the ingredient."
                              },
                              "count": {
                                "description": "Number of portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          }
                        ]
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "recipeId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "recipe"
                      },
                      "recipeId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Recipe id consumed as part of the meal."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional recipe revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a serving declared in the recipe yield."
                              },
                              "count": {
                                "description": "Number of yield portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "fraction"
                            ],
                            "properties": {
                              "type": {
                                "const": "batch"
                              },
                              "fraction": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Fraction of the recipe batch, such as 1/2 or 0.5."
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                ]
              },
              "description": "Ingredients and recipes consumed in this meal."
            }
          }
        }
      }
    }
  },
  {
    "name": "meal.adjust",
    "description": "Replace a complete meal by id using its current revision. Give a new requestId for each distinct write.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision",
        "meal"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        },
        "meal": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "type",
            "eatenAt",
            "items"
          ],
          "properties": {
            "type": {
              "enum": [
                "breakfast",
                "lunch",
                "dinner",
                "snack"
              ],
              "description": "Meal type: breakfast, lunch, dinner, or snack."
            },
            "eatenAt": {
              "type": "string",
              "format": "date-time",
              "description": "When the meal was eaten as an RFC 3339 timestamp with an offset."
            },
            "items": {
              "type": "array",
              "minItems": 1,
              "items": {
                "oneOf": [
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "ingredientId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "ingredient"
                      },
                      "ingredientId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Ingredient id consumed directly."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional ingredient revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "milliliters"
                              },
                              "amount": {
                                "description": "Volume in milliliters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "liters"
                              },
                              "amount": {
                                "description": "Volume in liters.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a portion declared on the ingredient."
                              },
                              "count": {
                                "description": "Number of portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          }
                        ]
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "recipeId",
                      "quantity"
                    ],
                    "properties": {
                      "type": {
                        "const": "recipe"
                      },
                      "recipeId": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Recipe id consumed as part of the meal."
                      },
                      "revision": {
                        "type": "integer",
                        "minimum": 1,
                        "description": "Optional recipe revision; omit for the current revision."
                      },
                      "quantity": {
                        "oneOf": [
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "grams"
                              },
                              "amount": {
                                "description": "Amount in grams.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "amount"
                            ],
                            "properties": {
                              "type": {
                                "const": "kilograms"
                              },
                              "amount": {
                                "description": "Amount in kilograms.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "portionId",
                              "count"
                            ],
                            "properties": {
                              "type": {
                                "const": "portion"
                              },
                              "portionId": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Id of a serving declared in the recipe yield."
                              },
                              "count": {
                                "description": "Number of yield portions.",
                                "oneOf": [
                                  {
                                    "type": "number"
                                  },
                                  {
                                    "type": "string"
                                  }
                                ]
                              }
                            }
                          },
                          {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "type",
                              "fraction"
                            ],
                            "properties": {
                              "type": {
                                "const": "batch"
                              },
                              "fraction": {
                                "type": "string",
                                "minLength": 1,
                                "description": "Fraction of the recipe batch, such as 1/2 or 0.5."
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                ]
              },
              "description": "Ingredients and recipes consumed in this meal."
            }
          }
        }
      }
    }
  },
  {
    "name": "meal.retract",
    "description": "Retract a meal from active views using its current revision, preserving event history. Requires a replay requestId.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current record revision for optimistic concurrency."
        }
      }
    }
  },
  {
    "name": "meal.get",
    "description": "Read a meal and its current revision, or a specific revision when provided.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Optional specific revision to read; omit for the current revision."
        }
      }
    }
  },
  {
    "name": "meal.list",
    "description": "List meals newest first. from is inclusive and to is exclusive; both are local YYYY-MM-DD days. Optionally filter by meal type and pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "from": {
          "type": "string",
          "format": "date",
          "description": "Inclusive start local date in YYYY-MM-DD format."
        },
        "to": {
          "type": "string",
          "format": "date",
          "description": "Exclusive end local date in YYYY-MM-DD format."
        },
        "type": {
          "enum": [
            "breakfast",
            "lunch",
            "dinner",
            "snack"
          ],
          "description": "Optional meal type filter."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "description": "Maximum number of meals per page (1-100)."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        }
      }
    }
  },
  {
    "name": "meal.summary",
    "description": "Summarize nutrients over the half-open local date range from inclusive to exclusive. Optionally group by mealType or day.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "properties": {
        "from": {
          "type": "string",
          "format": "date",
          "description": "Inclusive start local date in YYYY-MM-DD format."
        },
        "to": {
          "type": "string",
          "format": "date",
          "description": "Exclusive end local date in YYYY-MM-DD format."
        },
        "groupBy": {
          "enum": [
            "mealType",
            "day"
          ],
          "description": "Optional grouping: mealType or day."
        }
      }
    }
  },
  {
    "name": "medication_set_regimen",
    "description": "Create a medication regimen plan or replace an existing plan by id and revision. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "dependentRequired": {
        "id": [
          "revision"
        ],
        "revision": [
          "id"
        ]
      },
      "required": [
        "requestId",
        "regimen"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "regimen": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "category",
            "source",
            "dose",
            "schedule",
            "startsOn",
            "timeZone"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Regimen plan name."
            },
            "category": {
              "enum": [
                "medicine",
                "supplement"
              ],
              "description": "Plan or intake category: medicine or supplement."
            },
            "strength": {
              "type": "string",
              "minLength": 1,
              "description": "Optional strength text such as 500 mg."
            },
            "source": {
              "enum": [
                "prescribed",
                "self_directed",
                "unspecified"
              ],
              "description": "Independent source: prescribed, self_directed or unspecified."
            },
            "dose": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "amount",
                "unit"
              ],
              "properties": {
                "amount": {
                  "description": "Positive dose amount as a number or exact decimal string.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                },
                "unit": {
                  "type": "string",
                  "minLength": 1,
                  "description": "Dose unit such as mg, g, mL, tablet or capsule."
                }
              }
            },
            "schedule": {
              "oneOf": [
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "times"
                  ],
                  "properties": {
                    "type": {
                      "const": "daily"
                    },
                    "times": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 8,
                      "uniqueItems": true,
                      "description": "One to eight distinct local times in 24-hour HH:MM format.",
                      "items": {
                        "type": "string",
                        "pattern": "^([01][0-9]|2[0-3]):[0-5][0-9]$"
                      }
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "type",
                    "weekdays",
                    "times"
                  ],
                  "properties": {
                    "type": {
                      "const": "weekdays"
                    },
                    "weekdays": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 7,
                      "uniqueItems": true,
                      "description": "Chosen local weekdays.",
                      "items": {
                        "enum": [
                          "mon",
                          "tue",
                          "wed",
                          "thu",
                          "fri",
                          "sat",
                          "sun"
                        ]
                      }
                    },
                    "times": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 8,
                      "uniqueItems": true,
                      "description": "One to eight distinct local times in 24-hour HH:MM format.",
                      "items": {
                        "type": "string",
                        "pattern": "^([01][0-9]|2[0-3]):[0-5][0-9]$"
                      }
                    }
                  }
                }
              ]
            },
            "startsOn": {
              "type": "string",
              "format": "date",
              "description": "First included local date in YYYY-MM-DD format."
            },
            "endsOn": {
              "type": "string",
              "format": "date",
              "description": "Optional last included local date in YYYY-MM-DD format."
            },
            "timeZone": {
              "type": "string",
              "minLength": 1,
              "description": "Explicit supported IANA time zone identifier such as UTC or America/New_York."
            }
          }
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Regimen identifier returned by medication_set_regimen."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Existing regimen revision. Supply with id to replace a plan, or omit both to create one."
        }
      }
    }
  },
  {
    "name": "medication_end_regimen",
    "description": "Set an inclusive end date for a regimen using its current revision. Omit endsOn to end on the current local date in the regimen time zone. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Regimen identifier returned by medication_set_regimen."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current revision for optimistic concurrency."
        },
        "endsOn": {
          "type": "string",
          "format": "date",
          "description": "Optional inclusive end date. Omit to end on the current local date in the regimen time zone."
        }
      }
    }
  },
  {
    "name": "medication_regimens",
    "description": "List medication regimen plans with status and course progress. Optional status filter defaults to all.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "status": {
          "enum": [
            "active",
            "ended",
            "upcoming",
            "all"
          ],
          "default": "all",
          "description": "Optional regimen status filter. Defaults to all."
        }
      }
    }
  },
  {
    "name": "medication_record_intake",
    "description": "Record a taken intake for an existing scheduled occurrence or as a standalone intake. Supply exactly one of occurrenceId or standalone; dose may override the planned dose only with occurrenceId. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "oneOf": [
        {
          "required": [
            "occurrenceId"
          ],
          "not": {
            "required": [
              "standalone"
            ]
          }
        },
        {
          "required": [
            "standalone"
          ],
          "properties": {
            "occurrenceId": false,
            "dose": false
          }
        }
      ],
      "required": [
        "requestId",
        "occurredAt"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "occurredAt": {
          "type": "string",
          "format": "date-time",
          "description": "When the intake occurred, as an RFC 3339 timestamp with an explicit offset."
        },
        "occurrenceId": {
          "type": "string",
          "minLength": 1,
          "description": "Stable scheduled occurrence identifier in <regimenId>:<YYYY-MM-DD>:<HH:MM> format."
        },
        "standalone": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "category",
            "source",
            "dose"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "description": "Standalone intake name."
            },
            "category": {
              "enum": [
                "medicine",
                "supplement"
              ],
              "description": "Plan or intake category: medicine or supplement."
            },
            "strength": {
              "type": "string",
              "minLength": 1,
              "description": "Optional strength text such as 500 mg."
            },
            "source": {
              "enum": [
                "prescribed",
                "self_directed",
                "unspecified"
              ],
              "description": "Independent source: prescribed, self_directed or unspecified."
            },
            "dose": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "amount",
                "unit"
              ],
              "properties": {
                "amount": {
                  "description": "Positive dose amount as a number or exact decimal string.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                },
                "unit": {
                  "type": "string",
                  "minLength": 1,
                  "description": "Dose unit such as mg, g, mL, tablet or capsule."
                }
              }
            }
          }
        },
        "dose": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "amount",
            "unit"
          ],
          "properties": {
            "amount": {
              "description": "Positive dose amount as a number or exact decimal string.",
              "oneOf": [
                {
                  "type": "number",
                  "exclusiveMinimum": 0
                },
                {
                  "type": "string",
                  "minLength": 1
                }
              ]
            },
            "unit": {
              "type": "string",
              "minLength": 1,
              "description": "Dose unit such as mg, g, mL, tablet or capsule."
            }
          }
        }
      }
    }
  },
  {
    "name": "medication_skip_dose",
    "description": "Mark a scheduled medication occurrence as explicitly skipped. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "occurrenceId"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "occurrenceId": {
          "type": "string",
          "minLength": 1,
          "description": "Stable scheduled occurrence identifier in <regimenId>:<YYYY-MM-DD>:<HH:MM> format."
        }
      }
    }
  },
  {
    "name": "medication_correct_record",
    "description": "Correct or retract a medication record using its current revision. Omit replacement to retract and preserve history. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "recordId",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "recordId": {
          "type": "string",
          "minLength": 1,
          "description": "Record identifier returned by a previous intake or correction write."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current revision for optimistic concurrency."
        },
        "reason": {
          "type": "string",
          "description": "Optional reason for the correction or retraction."
        },
        "replacement": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "state"
              ],
              "properties": {
                "state": {
                  "enum": [
                    "taken",
                    "skipped"
                  ],
                  "description": "Replacement state: taken or skipped."
                },
                "occurredAt": {
                  "type": "string",
                  "format": "date-time",
                  "description": "RFC 3339 timestamp with offset. Required for taken; omit for skipped."
                },
                "dose": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "amount",
                    "unit"
                  ],
                  "properties": {
                    "amount": {
                      "description": "Positive dose amount as a number or exact decimal string.",
                      "oneOf": [
                        {
                          "type": "number",
                          "exclusiveMinimum": 0
                        },
                        {
                          "type": "string",
                          "minLength": 1
                        }
                      ]
                    },
                    "unit": {
                      "type": "string",
                      "minLength": 1,
                      "description": "Dose unit such as mg, g, mL, tablet or capsule."
                    }
                  }
                }
              }
            }
          ]
        }
      }
    }
  },
  {
    "name": "medication_schedule",
    "description": "List inclusive local-date scheduled occurrences with taken, skipped, unlogged or upcoming state.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "properties": {
        "from": {
          "type": "string",
          "format": "date",
          "description": "Inclusive start local date in YYYY-MM-DD format."
        },
        "to": {
          "type": "string",
          "format": "date",
          "description": "Inclusive end local date in YYYY-MM-DD format."
        },
        "regimenId": {
          "type": "string",
          "minLength": 1,
          "description": "Regimen identifier returned by medication_set_regimen."
        }
      }
    }
  },
  {
    "name": "medication_history",
    "description": "List medication records newest first with optional local-date, regimen and retraction filters. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "from": {
          "type": "string",
          "format": "date",
          "description": "Optional inclusive start local date in YYYY-MM-DD format."
        },
        "to": {
          "type": "string",
          "format": "date",
          "description": "Optional inclusive end local date in YYYY-MM-DD format."
        },
        "regimenId": {
          "type": "string",
          "minLength": 1,
          "description": "Regimen identifier returned by medication_set_regimen."
        },
        "includeRetracted": {
          "type": "boolean",
          "default": false,
          "description": "Include retracted records when true. Defaults to false."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 100,
          "description": "Maximum records per page (1-100). Defaults to 100."
        }
      }
    }
  },
  {
    "name": "medication_adherence",
    "description": "Summarize recorded adherence, streaks and course progress over an inclusive local-date range. Unlogged elapsed occurrences remain unknown.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "properties": {
        "from": {
          "type": "string",
          "format": "date",
          "description": "Inclusive start local date in YYYY-MM-DD format."
        },
        "to": {
          "type": "string",
          "format": "date",
          "description": "Inclusive end local date in YYYY-MM-DD format."
        },
        "regimenId": {
          "type": "string",
          "minLength": 1,
          "description": "Regimen identifier returned by medication_set_regimen."
        }
      }
    }
  },
  {
    "name": "record_workout",
    "description": "Record one completed workout. Use requestId as the replay key. Identical retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "workout"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "workout": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "day",
            "kind",
            "efforts"
          ],
          "properties": {
            "day": {
              "type": "string",
              "format": "date",
              "description": "Workout local date in YYYY-MM-DD format."
            },
            "time": {
              "type": "string",
              "description": "Optional local time in 24-hour HH:MM or HH:MM:SS format."
            },
            "kind": {
              "enum": [
                "simple",
                "strength",
                "cardio",
                "mixed"
              ],
              "description": "Workout kind: simple, strength, cardio or mixed. Mixed requires at least two effort types."
            },
            "notes": {
              "type": "string",
              "description": "Optional notes preserved as recorded."
            },
            "measurements": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "durationSeconds": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "Optional positive duration in seconds."
                },
                "distanceM": {
                  "description": "Optional positive distance in meters.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                },
                "avgHeartRateBpm": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "Average heart rate in beats per minute."
                },
                "caloriesKcal": {
                  "description": "Energy in kilocalories.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                }
              }
            },
            "efforts": {
              "type": "array",
              "minItems": 1,
              "maxItems": 100,
              "description": "Ordered efforts (1-100).",
              "items": {
                "oneOf": [
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name"
                    ],
                    "properties": {
                      "type": {
                        "const": "simple"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name"
                    ],
                    "properties": {
                      "type": {
                        "const": "cardio"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      },
                      "measurements": {
                        "type": "object",
                        "additionalProperties": false,
                        "properties": {
                          "durationSeconds": {
                            "type": "integer",
                            "minimum": 1,
                            "description": "Optional positive duration in seconds."
                          },
                          "distanceM": {
                            "description": "Optional positive distance in meters.",
                            "oneOf": [
                              {
                                "type": "number",
                                "exclusiveMinimum": 0
                              },
                              {
                                "type": "string",
                                "minLength": 1
                              }
                            ]
                          },
                          "avgHeartRateBpm": {
                            "type": "integer",
                            "minimum": 1,
                            "description": "Average heart rate in beats per minute."
                          },
                          "caloriesKcal": {
                            "description": "Energy in kilocalories.",
                            "oneOf": [
                              {
                                "type": "number",
                                "exclusiveMinimum": 0
                              },
                              {
                                "type": "string",
                                "minLength": 1
                              }
                            ]
                          }
                        }
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name",
                      "sets"
                    ],
                    "properties": {
                      "type": {
                        "const": "strength"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      },
                      "sets": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 100,
                        "description": "Strength sets in submitted order (1-100).",
                        "items": {
                          "type": "object",
                          "additionalProperties": false,
                          "properties": {
                            "reps": {
                              "type": "integer",
                              "minimum": 1,
                              "description": "Optional positive repetition count."
                            },
                            "durationSeconds": {
                              "type": "integer",
                              "minimum": 1,
                              "description": "Optional positive duration in seconds."
                            },
                            "distanceM": {
                              "description": "Optional positive distance in meters.",
                              "oneOf": [
                                {
                                  "type": "number",
                                  "exclusiveMinimum": 0
                                },
                                {
                                  "type": "string",
                                  "minLength": 1
                                }
                              ]
                            },
                            "load": {
                              "oneOf": [
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "bodyweight",
                                      "description": "Bodyweight load without added or external resistance."
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "external",
                                      "description": "External load in kilograms."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "added",
                                      "description": "Added load in kilograms on a bodyweight movement."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "assisted",
                                      "description": "Assisted load in kilograms that reduces resistance."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                }
                              ]
                            }
                          }
                        }
                      }
                    }
                  }
                ]
              }
            }
          }
        }
      }
    }
  },
  {
    "name": "correct_workout",
    "description": "Replace a workout using its current revision. Give a new requestId for each distinct write.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision",
        "workout"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Workout identifier returned by record_workout."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current revision for optimistic concurrency."
        },
        "workout": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "day",
            "kind",
            "efforts"
          ],
          "properties": {
            "day": {
              "type": "string",
              "format": "date",
              "description": "Workout local date in YYYY-MM-DD format."
            },
            "time": {
              "type": "string",
              "description": "Optional local time in 24-hour HH:MM or HH:MM:SS format."
            },
            "kind": {
              "enum": [
                "simple",
                "strength",
                "cardio",
                "mixed"
              ],
              "description": "Workout kind: simple, strength, cardio or mixed. Mixed requires at least two effort types."
            },
            "notes": {
              "type": "string",
              "description": "Optional notes preserved as recorded."
            },
            "measurements": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "durationSeconds": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "Optional positive duration in seconds."
                },
                "distanceM": {
                  "description": "Optional positive distance in meters.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                },
                "avgHeartRateBpm": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "Average heart rate in beats per minute."
                },
                "caloriesKcal": {
                  "description": "Energy in kilocalories.",
                  "oneOf": [
                    {
                      "type": "number",
                      "exclusiveMinimum": 0
                    },
                    {
                      "type": "string",
                      "minLength": 1
                    }
                  ]
                }
              }
            },
            "efforts": {
              "type": "array",
              "minItems": 1,
              "maxItems": 100,
              "description": "Ordered efforts (1-100).",
              "items": {
                "oneOf": [
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name"
                    ],
                    "properties": {
                      "type": {
                        "const": "simple"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name"
                    ],
                    "properties": {
                      "type": {
                        "const": "cardio"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      },
                      "measurements": {
                        "type": "object",
                        "additionalProperties": false,
                        "properties": {
                          "durationSeconds": {
                            "type": "integer",
                            "minimum": 1,
                            "description": "Optional positive duration in seconds."
                          },
                          "distanceM": {
                            "description": "Optional positive distance in meters.",
                            "oneOf": [
                              {
                                "type": "number",
                                "exclusiveMinimum": 0
                              },
                              {
                                "type": "string",
                                "minLength": 1
                              }
                            ]
                          },
                          "avgHeartRateBpm": {
                            "type": "integer",
                            "minimum": 1,
                            "description": "Average heart rate in beats per minute."
                          },
                          "caloriesKcal": {
                            "description": "Energy in kilocalories.",
                            "oneOf": [
                              {
                                "type": "number",
                                "exclusiveMinimum": 0
                              },
                              {
                                "type": "string",
                                "minLength": 1
                              }
                            ]
                          }
                        }
                      }
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "type",
                      "name",
                      "sets"
                    ],
                    "properties": {
                      "type": {
                        "const": "strength"
                      },
                      "name": {
                        "type": "string",
                        "minLength": 1,
                        "description": "Name of the exercise or activity."
                      },
                      "sets": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 100,
                        "description": "Strength sets in submitted order (1-100).",
                        "items": {
                          "type": "object",
                          "additionalProperties": false,
                          "properties": {
                            "reps": {
                              "type": "integer",
                              "minimum": 1,
                              "description": "Optional positive repetition count."
                            },
                            "durationSeconds": {
                              "type": "integer",
                              "minimum": 1,
                              "description": "Optional positive duration in seconds."
                            },
                            "distanceM": {
                              "description": "Optional positive distance in meters.",
                              "oneOf": [
                                {
                                  "type": "number",
                                  "exclusiveMinimum": 0
                                },
                                {
                                  "type": "string",
                                  "minLength": 1
                                }
                              ]
                            },
                            "load": {
                              "oneOf": [
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "bodyweight",
                                      "description": "Bodyweight load without added or external resistance."
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "external",
                                      "description": "External load in kilograms."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "added",
                                      "description": "Added load in kilograms on a bodyweight movement."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                },
                                {
                                  "type": "object",
                                  "additionalProperties": false,
                                  "required": [
                                    "type",
                                    "kg"
                                  ],
                                  "properties": {
                                    "type": {
                                      "const": "assisted",
                                      "description": "Assisted load in kilograms that reduces resistance."
                                    },
                                    "kg": {
                                      "description": "Positive load in kilograms. Required unless load type is bodyweight.",
                                      "oneOf": [
                                        {
                                          "type": "number",
                                          "exclusiveMinimum": 0
                                        },
                                        {
                                          "type": "string",
                                          "minLength": 1
                                        }
                                      ]
                                    }
                                  }
                                }
                              ]
                            }
                          }
                        }
                      }
                    }
                  }
                ]
              }
            }
          }
        },
        "reason": {
          "type": "string",
          "description": "Optional reason for the correction or retraction."
        }
      }
    }
  },
  {
    "name": "retract_workout",
    "description": "Retract a workout using its current revision and preserve its event history. Identical requestId retries return the original receipt.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "requestId",
        "id",
        "revision"
      ],
      "properties": {
        "requestId": {
          "type": "string",
          "minLength": 1,
          "description": "Required replay key. Identical retries return the original receipt."
        },
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Workout identifier returned by record_workout."
        },
        "revision": {
          "type": "integer",
          "minimum": 1,
          "description": "Current revision for optimistic concurrency."
        },
        "reason": {
          "type": "string",
          "description": "Optional reason for the correction or retraction."
        }
      }
    }
  },
  {
    "name": "list_workouts",
    "description": "List active workouts for one local day in recorded order. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "day"
      ],
      "properties": {
        "day": {
          "type": "string",
          "format": "date",
          "description": "Workout local date in YYYY-MM-DD format."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25,
          "description": "Maximum workouts per page (1-100). Defaults to 25."
        }
      }
    }
  },
  {
    "name": "workout_history",
    "description": "List workout revisions newest first with optional id and retraction filters. Pass nextCursor as cursor for the next page.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "description": "Workout identifier returned by record_workout."
        },
        "includeRetracted": {
          "type": "boolean",
          "default": true,
          "description": "Include retracted workouts when true. Defaults to true."
        },
        "cursor": {
          "type": "string",
          "description": "Opaque nextCursor returned by the previous page."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25,
          "description": "Maximum workouts per page (1-100). Defaults to 25."
        }
      }
    }
  },
  {
    "name": "weekly_review",
    "description": "Read a weekly health review for one person with optional date, reporting time zone, comparison mode and comparison date. Returns a structured report without recalculating metrics.",
    "inputSchema": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "date": {
          "type": "string",
          "format": "date",
          "description": "Any local date in YYYY-MM-DD format inside the reviewed week. Defaults to today in the reporting time zone."
        },
        "timeZone": {
          "type": "string",
          "description": "Explicit supported IANA time zone identifier. Defaults to UTC."
        },
        "comparison": {
          "type": "string",
          "enum": [
            "previous_week",
            "previous_four_weeks",
            "selected_week"
          ],
          "description": "Comparison mode: previous_week, previous_four_weeks or selected_week. Defaults to previous_week."
        },
        "comparisonDate": {
          "type": "string",
          "format": "date",
          "description": "Any local date in the comparison week in YYYY-MM-DD format. Required for selected_week."
        }
      }
    }
  }
];
