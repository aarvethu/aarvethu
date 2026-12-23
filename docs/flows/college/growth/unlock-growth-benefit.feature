@flow:COLL-GROWTH-UNLOCK @role:college @ui-verified
Feature: Unlock a growth benefit
  As a college partner I want to unlock the next growth level so that I receive its visibility benefits.

  Background:
    Given I am signed in as a college partner and I open the "Growth" tab of the college console

  Scenario: College unlocks the next level
    When I choose "Pay for next level" or "Unlock the next level"
    And I confirm the credits needed
    Then my college moves to the next level
    And its benefits show as "Unlocked"

  Scenario: Not enough credits
    Given my college does not have enough credits for the next level
    When I try to unlock it
    Then the unlock is refused and I am told to add credits
    And my level stays the same

  Scenario: Benefit cannot be unlocked
    Given the unlock fails
    Then I see the reason in a message
    And my level stays the same
