@flow:ADM-REQ-CORRECT @role:admin @ui-verified
Feature: Request partner corrections
  As a Super Admin I want to request partner corrections with a clear outcome.

  Background:
    Given I am signed in as a Super Admin and I open Partner Requests

  Scenario: Missing evidence
    When I identify fields to correct on an open request
    Then the applicant receives a private correction link and access stays closed

  Scenario: Closed
    When I try to return a closed request
    Then the decision is preserved

  Scenario: Access outside this role
    When I sign out or use an unauthorised account
    Then access is refused without revealing records or changing anything
