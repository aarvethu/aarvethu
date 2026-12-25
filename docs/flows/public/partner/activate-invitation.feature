@flow:PUB-REQ-ACTIVATE @role:public @missing-ui
Feature: Activate an approved partner invitation
  As an applicant I want to activate an approved partner invitation with a clear outcome.

  Background:
    Given I am on the public site and I open my setup invitation

  Scenario: Activate
    When I redeem a current invitation and verify the approved email for the matching role
    Then only the approved role and organisation are activated once
    And I can continue to the correct sign-in

  Scenario: Invalid
    When the link is expired, replaced, used or mismatched
    Then no access is created and I see recovery instructions
