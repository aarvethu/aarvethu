@flow:ADM-TRUST-SAVE @role:admin @ui-verified
Feature: Save trust rule weights
  As a Super Admin I want to save trust rule weights so that the scoring stays balanced.

  Background:
    Given I am signed in as a Super Admin and I open the "Trust & Payouts" tab of the Admin console

  Scenario: Admin saves valid weights
    When I change the four weights and they add up to 100
    And I choose "Save changes"
    Then the weights are saved and kept after I reload

  Scenario: Weights do not add up to 100
    When the four weights do not add up to 100
    And I choose "Save changes"
    Then the save is refused
    And I see that the weights must total 100

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see the reason in a message
    And the old weights stay
