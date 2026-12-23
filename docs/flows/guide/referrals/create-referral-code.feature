@flow:GUIDE-REFERRAL-CREATE @role:guide @ui-verified
Feature: Create a referral code
  As a guide I want to create a referral code for a student so that the student gets connected to me.

  Background:
    Given I am signed in as a guide and I open the "Student Connect" tab of the guide console

  Scenario: Guide creates a referral code
    Then I see "Student Connect"
    When I choose "Create referral code"
    Then a new code appears in my list of referral codes
    And I can share it with the student

  Scenario: No codes yet
    Given I have not created a code
    Then I see "No referral codes yet"
    And I see "Mint one and share it with a student."

  Scenario: Creating fails
    Given the code cannot be created
    Then I see the reason in a message
    And no new code appears
