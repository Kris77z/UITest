from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


class PlanRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    target_url: str
    project_path: Optional[str] = None
    previous_plan: Optional[str] = None
    user_feedback: Optional[str] = None
    # Accept both snake_case and camelCase for frontend compatibility
    test_intent: Optional[str] = Field(None, alias="testIntent")
    light_mode: Optional[bool] = Field(True, alias="lightMode")
    code_context: Optional[str] = None

    @classmethod
    def __get_validators__(cls):
        yield cls._alias_intent_validator
        yield from super().__get_validators__()

    @classmethod
    def _alias_intent_validator(cls, values):
        # Support alternative key "intent" or "testIntent"
        if isinstance(values, dict):
            if "intent" in values and "testIntent" not in values and "test_intent" not in values:
                values["testIntent"] = values["intent"]
        return values


class TestScenario(BaseModel):
    name: str
    steps: List[str]
    expected: str
    route: Optional[str] = None


class AnalysisResult(BaseModel):
    summary: str
    complexity: str
    key_findings: List[str]
    risks: List[str]


class TestPlan(BaseModel):
    analysis: AnalysisResult
    reasoning: Optional[str] = None
    scenarios: List[TestScenario]
    raw_plan: str
    surface_impacts: Optional[List[Dict[str, Any]]] = None
    execution_order: Optional[List[str]] = None


class PlanDslRequest(BaseModel):
    requirement: str
    base_url: Optional[str] = None
    user_feedback: Optional[str] = None


class PlanDsl(BaseModel):
    suite: str
    baseUrl: Optional[str] = None
    steps: List[Dict[str, Any]]


class PlanPatch(BaseModel):
    op: str
    stepIndex: int
    step: Optional[Dict[str, Any]] = None
    reason: Optional[str] = None


class PlanPatchRequest(BaseModel):
    plan: PlanDsl
    run_result: Dict[str, Any]


class PlanPatchResponse(BaseModel):
    patch: List[PlanPatch]
