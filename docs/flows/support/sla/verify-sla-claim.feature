@flow:SUP-SLA-VERIFY @role:support @ui-verified
Feature: Verify a service-level claim
  As a support user I want to verify a claim that a college missed its decision deadline so that the student gets compensation.

  Background:
    Given I am signed in as a support user and I open the "SLA Queue" tab of the support console

  Scenario: Support user verifies a breach
    Then I see the claims queue with "Applications older than 24h without a college decision appear here." when there are items
    When I choose "Verify" on a claim
    Then the claim is marked as a verified breach
    And the credit compensation is applied to the student

  Scenario: No breaches
    Then I see "No breaches"

  Scenario: Verifying fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the claim stays open
