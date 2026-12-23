@flow:SUP-SLA-REJECT @role:support @ui-verified
Feature: Reject a service-level claim
  As a support user I want to reject a claim that is not valid so that no compensation is paid by mistake.

  Background:
    Given I am signed in as a support user and I open the "SLA Queue" tab of the support console

  Scenario: Support user rejects a claim
    When I choose "Reject" on a claim
    Then I give the reason
    And the claim is marked as rejected with no compensation

  Scenario: Rejecting fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the claim stays open

  Scenario: No breaches
    Then I see "No breaches" and no action is available
