from typing import Optional, List, Dict, Any
from pydantic import BaseModel


class PlanRequest(BaseModel):
    target_url: str
    project_path: Optional[str] = None
    previous_plan: Optional[str] = None
    user_feedback: Optional[str] = None
    code_context: Optional[str] = None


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
