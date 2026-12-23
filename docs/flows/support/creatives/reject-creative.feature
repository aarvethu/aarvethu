@flow:SUP-CREATIVE-REJECT @role:support @ui-verified
Feature: Reject a sponsor creative
  As a support user I want to reject a creative that does not meet the rules so that it is not shown.

  Background:
    Given I am signed in as a support user and I open the "Creatives" tab of the support console

  Scenario: Support user rejects a creative
    When I choose "Reject" on a creative
    Then the creative is rejected and the college is told

  Scenario: Rejecting fails
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the creative stays pending

  Scenario: Nothing to review
    Then I see "Nothing to review" and no action is available
